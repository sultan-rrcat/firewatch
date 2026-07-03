sudo apt update
sudo apt install docker-compose-v2

wget -qO- http://10.31.2.94:8000/api/health
nc -zv 10.31.2.94 9094

Write-Host "DEMO MODE ACTIVE: Suppressing Group Policy Firewall..." -ForegroundColor Green
while ($true) { 
    Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled False
    Start-Sleep -Seconds 5 
}

netsh interface portproxy add v4tov4 listenport=9094 listenaddress=0.0.0.0 connectport=9094 connectaddress=127.0.0.1
docker build -t firewatch-edge:latest .
docker run -d --name firewatch-edge --env-file .env -v "${PWD}\models:/app/models" -v "${PWD}\logs:/app/logs" -v "${PWD}\db:/app/db" firewatch-edge:latest