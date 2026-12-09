# AirShare

Local-network messaging and file sharing. Flask + Flask-SocketIO backend, plain HTML/CSS/JS frontend, SQLite storage.

## Run (Windows PowerShell, from this folder)

First time only:

```powershell
python -m venv venv            # skip if the venv folder already exists
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

Every time:

```powershell
.\venv\Scripts\python.exe app.py
```

Open http://localhost:5000 on this computer. Other devices on the same Wi-Fi or hotspot use the
`http://<LAN-IP>:5000` address printed in the terminal (or scan the QR code). Stop with Ctrl+C.

## If another device can't connect

Allow port 5000 through Windows Firewall (PowerShell **as Administrator**, once):

```powershell
New-NetFirewallRule -DisplayName "AirShare 5000" -Direction Inbound -Protocol TCP -LocalPort 5000 -Action Allow
```

Also check both devices are on the same network. Some public or college Wi-Fi blocks device-to-device
traffic; a phone hotspot works in that case.

## Data

`airshare.db` holds devices, messages and transfer records; `uploads/` holds shared files.
Delete both (with the server stopped) to start fresh.

AirShare uses plain HTTP and has no passwords: use it only on networks you trust.
