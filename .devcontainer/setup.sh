#!/usr/bin/env bash
set -euo pipefail

sudo apt-get update -y
sudo apt-get install -y mariadb-server
sudo docker-php-ext-install pdo_mysql mysqli 2>/dev/null || true

sudo mkdir -p /run/mysqld && sudo chown mysql:mysql /run/mysqld
sudo service mariadb start || sudo service mysql start

sudo mysql <<'SQL'
CREATE DATABASE IF NOT EXISTS it_panel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'it_panel'@'127.0.0.1' IDENTIFIED BY 'panel_dev_pw';
CREATE USER IF NOT EXISTS 'it_panel'@'localhost' IDENTIFIED BY 'panel_dev_pw';
GRANT ALL ON it_panel.* TO 'it_panel'@'127.0.0.1';
GRANT ALL ON it_panel.* TO 'it_panel'@'localhost';
FLUSH PRIVILEGES;
SQL

if [ -z "$(sudo mysql -N -e "SHOW TABLES FROM it_panel LIKE 'admins'")" ]; then
  sudo mysql it_panel < database/schema.sql
fi
