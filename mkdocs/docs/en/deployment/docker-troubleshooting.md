# Docker Troubleshooting

Start by checking which launch method and port you used:

- `docker run -p 8081:80 ...` → port `8081`
- `docker compose --env-file .env -f docker/docker-compose.yml up -d` → default port `28081`
- `docker compose -f docker/docker-compose.dev.yml up -d --build` → default port `28082`

## Quick Diagnostic Checklist

```bash
docker ps -a
docker logs prompt-optimizer
curl http://localhost:<port>/
curl http://localhost:<port>/mcp
docker exec -it prompt-optimizer cat /usr/share/nginx/html/config.js
```

## Common Issues

### Page will not load
Check container status and logs with `docker ps -a` and `docker logs prompt-optimizer`, and confirm the host port is not already in use.

### Environment variables did not take effect
The container writes `VITE_*` variables into `/usr/share/nginx/html/config.js` on startup. Verify that variable names start with `VITE_`, are passed into Compose/Docker, and restart the container (`docker compose down && docker compose up -d`), then hard-refresh the browser.

### Cannot reach local Ollama / host services from inside Docker
Inside a container, `localhost` points to the container itself. Use `http://host.docker.internal:11434/v1` instead (on Linux, add `extra_hosts: ["host.docker.internal:host-gateway"]`, which is already included in `docker/docker-compose.dev.yml`).

### `/mcp` endpoint fails or Basic Auth blocks access
Nginx proxies `/mcp` to the internal MCP process (`localhost:3000`) and bypasses `ACCESS_PASSWORD` Basic Auth on `/mcp`. Inspect `docker logs prompt-optimizer` and `/etc/supervisor/conf.d/supervisord.conf` to confirm both Nginx and the MCP server are running. Use MCP Inspector (`npx @modelcontextprotocol/inspector`) rather than `curl` to verify full MCP handshakes.

## Related Pages

- [Basic Docker Deployment](docker-basic.md)
- [Advanced Docker Configuration](docker-advanced.md)
- [MCP Server](../user/mcp-server.md)
