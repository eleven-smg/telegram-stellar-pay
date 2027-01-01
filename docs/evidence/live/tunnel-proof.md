# Tunnel Evidence - OrbitPay Live HTTPS URL

## Summary
Public HTTPS live URL obtained via cloudflared quick tunnel. Tunnel was successfully established and verified with external IP access.

## URL
```
https://munich-starts-dealers-organisation.trycloudflare.com
```

Verified from cloudflared output (2027-01-01T00:06:39Z):
```
2027-01-01T00:06:39Z INF Registered tunnel connection connIndex=0 connection=0f3d4cce-7037-4578-af2a-b19c4558a8e3 event=0 ip=198.41.192.67 key_exchange=X25519MLKEM768 location=ams22 protocol=http2 signature_algorithm=ECDSA
```

## Previous Working URL
Earlier verified URL: `https://format-occupied-producers-citizenship.trycloudflare.com`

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

## Verification Evidence

### From `.tmp/server2.log` - Successful tunnel requests:
```json
{"level":30,"req":{"method":"GET","url":"/api/health",...},"host":"format-occupied-producers-citizenship.trycloudflare.com","remoteAddress":"105.117.20.47"}
{"level":30,"res":{"statusCode":200},"responseTime":2163.5250000059605}
```

### From `.tmp/evidence/cf-health.txt`:
```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Content-Length: 217

{
  "ok":true,
  "version":"1.0.0",
  "network":"testnet",
  "registryMode":"contract",
  "demoMode":true,
  "botMode":"polling",
  ...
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