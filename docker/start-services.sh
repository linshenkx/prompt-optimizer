#!/bin/sh

# 创建日志目录
mkdir -p /var/log/supervisor

# 处理nginx配置文件中的环境变量
echo "Processing nginx configuration with environment variables..."
envsubst '${NGINX_PORT}' < /etc/nginx/http.d/default.conf > /tmp/nginx.conf
mv /tmp/nginx.conf /etc/nginx/http.d/default.conf
echo "Nginx configuration updated with NGINX_PORT=${NGINX_PORT}"

# 运行原有的nginx初始化脚本
echo "Running nginx initialization scripts..."
for script in /docker-entrypoint.d/*.sh; do
    if [ -f "$script" ] && [ -x "$script" ]; then
        echo "Running $script"
        sh "$script" || echo "WARNING: $script failed with exit code $?"
    elif [ -f "$script" ]; then
        echo "WARNING: $script is not executable, attempting to run anyway..."
        sh "$script" || echo "WARNING: $script failed with exit code $?"
    fi
done

# 验证config.js是否已生成（不输出内容，避免泄露运行时配置密钥）
if [ -f "/usr/share/nginx/html/config.js" ]; then
    echo "✅ config.js generated successfully ($(wc -c < /usr/share/nginx/html/config.js) bytes)"
else
    echo "❌ ERROR: config.js was not generated!"
    echo "Attempting manual generation..."
    sh /docker-entrypoint.d/40-generate-config.sh || echo "Manual generation failed"
fi

echo "Starting services with supervisor..."
echo "MCP Server will run on port: ${MCP_HTTP_PORT}"
echo "MCP Server log level: ${MCP_LOG_LEVEL}"

# 启动supervisor
exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
