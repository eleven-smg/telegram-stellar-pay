#![no_std]
//! OrbitPay username registry.
//!
//! Maps a lowercase `@handle` and a hashed Telegram user id to an ed25519 public key — the raw form
//! of a Stellar account address. Writes are authorised by an ed25519 signature over a
//! domain-separated message, which means:
//!   * the registry never holds funds or keys,
//!   * registration can be **fee-sponsored** (a relayer submits, the user only signs),
//!   * the signature is bound to the handle *and* the Telegram hash, so it cannot be replayed
//!     for a different handle or a different Telegram account.
//!
//! Public keys are stored instead of `Address` values so the contract never needs to convert
//! between `Address` and raw key bytes; clients derive the `G...` address with standard StrKey.

// Tests run on the host and need the standard library for `catch_unwind` and `Vec`.
#[cfg(test)]
extern crate std;

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, Bytes, BytesN, Env, String,
    Vec,
};

pub const REGISTER_PREFIX: &[u8] = b"orbitpay:register:v1:";
pub const RENAME_PREFIX: &[u8] = b"orbitpay:rename:v1:";
pub const MIN_USERNAME_LEN: u32 = 3;
pub const MAX_USERNAME_LEN: u32 = 20;
/// ~30 days of ledgers at 5s close time.
const TTL_THRESHOLD: u32 = 17_280;
const TTL_EXTEND_TO: u32 = 518_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    InvalidUsername = 1,
    UsernameTaken = 2,
    TgAlreadyRegistered = 3,
    BadSignature = 4,
    NotRegistered = 5,
    UsernameUnchanged = 6,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Profile {
    pub username: String,
    pub tg_hash: BytesN<32>,
    pub updated_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RegistryStats {
    pub registrations: u32,
    pub renames: u32,
}

#[contracttype]
pub enum DataKey {
    /// lowercase handle -> pubkey
    Name(String),
    /// sha256("orbitpay:tg:v1:" + telegram id) -> pubkey
    Tg(BytesN<32>),
    /// pubkey -> Profile
    Profile(BytesN<32>),
    Stats,
}

#[contract]
pub struct OrbitRegistry;

#[contractimpl]
impl OrbitRegistry {
    /// Register a handle for `pubkey`. `sig` must be an ed25519 signature over
    /// `"orbitpay:register:v1:" || username_bytes || tg_hash`.
    pub fn register(
        env: Env,
        pubkey: BytesN<32>,
        tg_hash: BytesN<32>,
        username: String,
        sig: BytesN<64>,
    ) -> Result<(), Error> {
        validate_username(&username)?;
        verify_sig(&env, &pubkey, &sig, REGISTER_PREFIX, &username, &tg_hash)?;

        let name_key = DataKey::Name(username.clone());
        if let Some(existing) = env.storage().persistent().get::<_, BytesN<32>>(&name_key) {
            if existing != pubkey {
                return Err(Error::UsernameTaken);
            }
        }

        let tg_key = DataKey::Tg(tg_hash.clone());
        match env.storage().persistent().get::<_, BytesN<32>>(&tg_key) {
            Some(existing) if existing != pubkey => return Err(Error::TgAlreadyRegistered),
            _ => {}
        }

        // A pubkey can only hold one handle: free the previous one when re-registering.
        if let Some(old) = env
            .storage()
            .persistent()
            .get::<_, Profile>(&DataKey::Profile(pubkey.clone()))
        {
            if old.username == username {
                return Err(Error::UsernameUnchanged);
            }
            env.storage()
                .persistent()
                .remove(&DataKey::Name(old.username.clone()));
        }

        env.storage().persistent().set(&name_key, &pubkey);
        env.storage().persistent().set(&tg_key, &pubkey);
        env.storage().persistent().set(
            &DataKey::Profile(pubkey.clone()),
            &Profile {
                username: username.clone(),
                tg_hash: tg_hash.clone(),
                updated_at: env.ledger().timestamp(),
            },
        );
        bump(&env, &name_key);
        bump(&env, &tg_key);
        bump(&env, &DataKey::Profile(pubkey.clone()));

        let mut stats = stats(&env);
        stats.registrations += 1;
        env.storage().persistent().set(&DataKey::Stats, &stats);
        bump(&env, &DataKey::Stats);

        env.events()
            .publish((symbol_short!("register"),), (username, tg_hash, pubkey));
        Ok(())
    }

    /// Change the handle for an already-registered `pubkey`.
    /// `sig` is over `"orbitpay:rename:v1:" || new_username || tg_hash`.
    pub fn rename(
        env: Env,
        pubkey: BytesN<32>,
        new_username: String,
        sig: BytesN<64>,
    ) -> Result<(), Error> {
        validate_username(&new_username)?;
        let profile_key = DataKey::Profile(pubkey.clone());
        let profile = env
            .storage()
            .persistent()
            .get::<_, Profile>(&profile_key)
            .ok_or(Error::NotRegistered)?;
        verify_sig(&env, &pubkey, &sig, RENAME_PREFIX, &new_username, &profile.tg_hash)?;

        if profile.username == new_username {
            return Err(Error::UsernameUnchanged);
        }
        let new_key = DataKey::Name(new_username.clone());
        if let Some(existing) = env.storage().persistent().get::<_, BytesN<32>>(&new_key) {
            if existing != pubkey {
                return Err(Error::UsernameTaken);
            }
        }

        env.storage()
            .persistent()
            .remove(&DataKey::Name(profile.username.clone()));

        env.storage().persistent().set(&new_key, &pubkey);
        env.storage().persistent().set(
            &profile_key,
            &Profile {
                username: new_username.clone(),
                tg_hash: profile.tg_hash.clone(),
                updated_at: env.ledger().timestamp(),
            },
        );
        bump(&env, &new_key);
        bump(&env, &profile_key);

        let mut stats = stats(&env);
        stats.renames += 1;
        env.storage().persistent().set(&DataKey::Stats, &stats);
        bump(&env, &DataKey::Stats);

        env.events().publish(
            (symbol_short!("rename"),),
            (new_username, profile.tg_hash, pubkey),
        );
        Ok(())
    }

    pub fn resolve_name(env: Env, username: String) -> Option<BytesN<32>> {
        env.storage().persistent().get(&DataKey::Name(username))
    }

    pub fn resolve_tg(env: Env, tg_hash: BytesN<32>) -> Option<BytesN<32>> {
        env.storage().persistent().get(&DataKey::Tg(tg_hash))
    }

    pub fn profile(env: Env, pubkey: BytesN<32>) -> Option<Profile> {
        env.storage().persistent().get(&DataKey::Profile(pubkey))
    }

    pub fn stats(env: Env) -> RegistryStats {
        stats(&env)
    }

    /// Resolve several handles at once (cheap for clients, one round trip).
    pub fn resolve_many(env: Env, usernames: Vec<String>) -> Vec<Option<BytesN<32>>> {
        let mut out = Vec::new(&env);
        for name in usernames {
            out.push_back(env.storage().persistent().get(&DataKey::Name(name)));
        }
        out
    }
}

fn stats(env: &Env) -> RegistryStats {
    env.storage()
        .persistent()
        .get(&DataKey::Stats)
        .unwrap_or(RegistryStats {
            registrations: 0,
            renames: 0,
        })
}

fn bump(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn verify_sig(
    env: &Env,
    pubkey: &BytesN<32>,
    sig: &BytesN<64>,
    prefix: &[u8],
    username: &String,
    tg_hash: &BytesN<32>,
) -> Result<(), Error> {
    let len = username.len() as usize;
    let mut name = [0u8; MAX_USERNAME_LEN as usize];
    username.copy_into_slice(&mut name[..len]);

    let mut buf = [0u8; 128];
    let mut i = 0usize;
    buf[i..i + prefix.len()].copy_from_slice(prefix);
    i += prefix.len();
    buf[i..i + len].copy_from_slice(&name[..len]);
    i += len;
    buf[i..i + 32].copy_from_slice(&tg_hash.to_array());
    i += 32;

    let msg = Bytes::from_slice(env, &buf[..i]);
    env.crypto().ed25519_verify(pubkey, &msg, sig);
    Ok(())
}

fn validate_username(username: &String) -> Result<(), Error> {
    let len = username.len();
    if !(MIN_USERNAME_LEN..=MAX_USERNAME_LEN).contains(&len) {
        return Err(Error::InvalidUsername);
    }
    let mut buf = [0u8; MAX_USERNAME_LEN as usize];
    username.copy_into_slice(&mut buf[..len as usize]);
    for (idx, b) in buf[..len as usize].iter().enumerate() {
        let ok = match b {
            b'a'..=b'z' | b'0'..=b'9' | b'_' => true,
            _ => false,
        };
        if !ok {
            return Err(Error::InvalidUsername);
        }
        if idx == 0 && !b.is_ascii_lowercase() {
            return Err(Error::InvalidUsername);
        }
    }
    Ok(())
}

#[cfg(test)]
mod test;
