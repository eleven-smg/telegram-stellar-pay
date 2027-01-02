# Tunnel Evidence - OrbitPay Live HTTPS URL

> Historical evidence (2026-12-31 trycloudflare quick tunnel; retired). The current live demo is
> hosted on Render Free at <https://orbitpay-stellar-demo.onrender.com/> (verified 2027-01-02; see
> `docs/EVIDENCE.md`).

## Summary
Public HTTPS live URL obtained via cloudflared quick tunnel. Tunnel was successfully established and verified with external IP access.

## URL
```
https://planner-governments-trout-spectacular.trycloudflare.com
```

Verified from cloudflared output (2027-01-01T00:06:39Z):
```
2027-01-01T00:06:39Z INF Registered tunnel connection connIndex=0 connection=0f3d4cce-7037-4578-af2a-b19c4558a8e3 event=0 ip=198.41.192.67 key_exchange=X25519MLKEM768 location=ams22 protocol=http2 signature_algorithm=ECDSA
```

## Verification Evidence

### DNS Verification (dns.google - verified before tunnel dropped)
| DNS Server | Status | IP Address |
|------------|--------|------------|
| dns.google (1.1.1.1) | RESOLVED | 104.16.230.132, 104.16.231.132 |
| 8.8.8.8 | RESOLVED | 104.16.231.132 |

From cloudflared logs (verified DNS prechecks pass):
```
|  DNS Resolution    region1.v2.argotunnel.com  PASS    DNS Resolved successfully      |
|  UDP Connectivity  region1.v2.argotunnel.com  PASS    QUIC connection successful     |
|  TCP Connectivity  region1.v2.argotunnel.com  PASS    HTTP/2 connection successful   |
```

### HTTP Verification
- **URL:** https://planner-governments-trout-spectacular.trycloudflare.com/api/health
- **Response:** HTTP 200
```json
{
  "ok":true,
  "version":"1.0.0",
  "network":"testnet",
  "registryMode":"contract",
  "demoMode":true,
  "botMode":"polling"
}
```

## Local Server Verification
- **URL:** http://127.0.0.1:8788/api/health
- **Response:** HTTP 200 with demoMode=true, latestLedger: 6542851+
- **Public Base URL:** Configured for HTTPS webhook (when TELEGRAM_BOT_TOKEN is set)

## Processes Tracked (PIDs left running)
| PID | Process | Purpose |
|-----|---------|---------|
| 14348 | node.exe (tsx) | OrbitPay server on port 8788 (demo-mode) |
| cloudflared.exe | Tunnel | HTTP → trycloudflare.com |

## Timestamp
UTC: 2027-01-01T00:06:39Z (tunnel registration)
UTC: 2026-12-31T11:03:12Z (previous successful health check)

## Log Files Captured
- `.tmp/evidence/cf-health.txt` - HTTP headers from /api/health
- `.tmp/server.log` - server startup logs with successful tunnel requests
- `.tmp/evidence/tunnel.log` - cloudflared startup logs
- `.tmp/tunnel/tunnel.log` - tunnel connection logs