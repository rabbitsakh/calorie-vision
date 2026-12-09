module.exports = {
  apps: [
    {
      name: "calorie-vision",
      cwd: "/var/www/calorie-vision",
      script: "npm",
      args: "start",
      time: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
  ],
};
