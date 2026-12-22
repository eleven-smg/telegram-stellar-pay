use super::*;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{testutils::Ledger, BytesN, Env, String, Vec};

fn env() -> Env {
    let env = Env::default();
    env.ledger().set_timestamp(1_700_000_000);
    env
}

fn key(seed: u8) -> SigningKey {
    SigningKey::from_bytes(&[seed; 32])
}

fn pk(env: &Env, sk: &SigningKey) -> BytesN<32> {
    BytesN::from_array(env, &sk.verifying_key().to_bytes())
}

fn tg(seed: u8) -> [u8; 32] {
    [seed; 32]
}

fn sign(sk: &SigningKey, prefix: &[u8], username: &str, tg_hash: [u8; 32]) -> [u8; 64] {
    let mut msg = std::vec::Vec::new();
    msg.extend_from_slice(prefix);
    msg.extend_from_slice(username.as_bytes());
    msg.extend_from_slice(&tg_hash);
    sk.sign(&msg).to_bytes()
}

fn register(env: &Env, client: &OrbitRegistryClient, sk: &SigningKey, name: &str, tg_seed: u8) -> Result<(), Error> {
    let t = tg(tg_seed);
    let sig = sign(sk, REGISTER_PREFIX, name, t);
    // `try_*` returns `Result<Result<T, ConversionError>, Result<ContractError, InvokeError>>`:
    // the contract's own error is the inner value of the outer `Err`.
    match client.try_register(
        &pk(env, sk),
        &BytesN::from_array(env, &t),
        &String::from_str(env, name),
        &BytesN::from_array(env, &sig),
    ) {
        Ok(Ok(())) => Ok(()),
        Err(Ok(err)) => Err(err),
        _ => Err(Error::BadSignature),
    }
}

#[test]
fn registers_and_resolves() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);

    register(&env, &client, &alice, "alice", 7).unwrap();

    let resolved = client.resolve_name(&String::from_str(&env, "alice"));
    assert_eq!(resolved, Some(pk(&env, &alice)));
    assert_eq!(client.resolve_tg(&BytesN::from_array(&env, &tg(7))), Some(pk(&env, &alice)));

    let profile = client.profile(&pk(&env, &alice)).unwrap();
    assert_eq!(profile.username, String::from_str(&env, "alice"));
    assert_eq!(profile.tg_hash, BytesN::from_array(&env, &tg(7)));
    assert_eq!(profile.updated_at, 1_700_000_000);

    let stats = client.stats();
    assert_eq!(stats.registrations, 1);
    assert_eq!(stats.renames, 0);
}

#[test]
fn rejects_taken_username() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);
    let bob = key(2);

    register(&env, &client, &alice, "alice", 7).unwrap();
    let res = register(&env, &client, &bob, "alice", 8);
    assert_eq!(res, Err(Error::UsernameTaken));
}

#[test]
fn rejects_reused_telegram_hash() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);
    let bob = key(2);

    register(&env, &client, &alice, "alice", 7).unwrap();
    let res = register(&env, &client, &bob, "bob", 7);
    assert_eq!(res, Err(Error::TgAlreadyRegistered));
}

#[test]
fn rejects_replayed_signature_for_other_handle() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);
    let t = tg(7);
    let sig = sign(&alice, REGISTER_PREFIX, "alice", t);

    // Same signature, different username -> must not verify.
    let res = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        client.register(
            &pk(&env, &alice),
            &BytesN::from_array(&env, &t),
            &String::from_str(&env, "mallory"),
            &BytesN::from_array(&env, &sig),
        )
    }));
    assert!(res.is_err());
}

#[test]
fn rejects_wrong_signer() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);
    let mallory = key(9);
    let t = tg(7);
    let sig = sign(&mallory, REGISTER_PREFIX, "alice", t);

    let res = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        client.register(
            &pk(&env, &alice),
            &BytesN::from_array(&env, &t),
            &String::from_str(&env, "alice"),
            &BytesN::from_array(&env, &sig),
        )
    }));
    assert!(res.is_err());
}

#[test]
fn rename_frees_the_old_handle() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);
    let bob = key(2);

    register(&env, &client, &alice, "alice", 7).unwrap();

    let t = tg(7);
    let sig = sign(&alice, RENAME_PREFIX, "alice2", t);
    client.rename(
        &pk(&env, &alice),
        &String::from_str(&env, "alice2"),
        &BytesN::from_array(&env, &sig),
    );

    assert_eq!(client.resolve_name(&String::from_str(&env, "alice")), None);
    assert_eq!(
        client.resolve_name(&String::from_str(&env, "alice2")),
        Some(pk(&env, &alice))
    );
    assert_eq!(client.stats().renames, 1);

    // The freed handle can be claimed by someone else.
    register(&env, &client, &bob, "alice", 8).unwrap();
    assert_eq!(
        client.resolve_name(&String::from_str(&env, "alice")),
        Some(pk(&env, &bob))
    );
}

#[test]
fn rename_requires_registration() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);
    let t = tg(7);
    let sig = sign(&alice, RENAME_PREFIX, "alice2", t);
    let res = client.try_rename(
        &pk(&env, &alice),
        &String::from_str(&env, "alice2"),
        &BytesN::from_array(&env, &sig),
    );
    assert_eq!(res, Err(Ok(Error::NotRegistered)));
}

#[test]
fn rejects_invalid_usernames() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);

    for name in ["ab", "Alice", "1alice", "alice!", "this_name_is_way_too_long"] {
        let res = register(&env, &client, &alice, name, 7);
        assert_eq!(res, Err(Error::InvalidUsername), "expected {name} to be rejected");
    }
}

#[test]
fn rejects_same_username_again() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);
    register(&env, &client, &alice, "alice", 7).unwrap();
    assert_eq!(register(&env, &client, &alice, "alice", 7), Err(Error::UsernameUnchanged));
}

#[test]
fn resolve_many_returns_optionals_in_order() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    let alice = key(1);
    let bob = key(2);
    register(&env, &client, &alice, "alice", 7).unwrap();
    register(&env, &client, &bob, "bob", 8).unwrap();

    let mut names = Vec::new(&env);
    names.push_back(String::from_str(&env, "alice"));
    names.push_back(String::from_str(&env, "nobody"));
    names.push_back(String::from_str(&env, "bob"));

    let out = client.resolve_many(&names);
    assert_eq!(out.get(0), Some(Some(pk(&env, &alice))));
    assert_eq!(out.get(1), Some(None));
    assert_eq!(out.get(2), Some(Some(pk(&env, &bob))));
}

#[test]
fn unknown_names_resolve_to_none() {
    let env = env();
    let id = env.register(OrbitRegistry, ());
    let client = OrbitRegistryClient::new(&env, &id);
    assert_eq!(client.resolve_name(&String::from_str(&env, "ghost")), None);
    assert_eq!(client.resolve_tg(&BytesN::from_array(&env, &tg(99))), None);
    assert_eq!(client.stats().registrations, 0);
}
