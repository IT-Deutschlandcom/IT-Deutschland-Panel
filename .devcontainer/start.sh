#!/usr/bin/env bash
sudo mkdir -p /run/mysqld && sudo chown mysql:mysql /run/mysqld
sudo service mariadb start || sudo service mysql start

# Nur für die Vorschau; der Schlüssel wird bei der Admin-Einrichtung abgefragt.
export DB_PASSWORD=panel_dev_pw
export PANEL_REGISTRATION_KEY=preview-registration-key-0123456789abcdef

pkill -f "php -S 0.0.0.0:8000" 2>/dev/null || true
nohup php -S 0.0.0.0:8000 -t . >/tmp/php-server.log 2>&1 &
echo "Panel läuft auf Port 8000. Einrichtungsschlüssel: $PANEL_REGISTRATION_KEY"
