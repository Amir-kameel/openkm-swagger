# OpenKM 6.3 CE · HR Swagger UI

This local explorer covers 20 OpenKM REST operations. It includes Swagger UI 5.36.0, the OpenAPI 3.0.3 definition and a small in-memory simulator. Node.js 22 or newer is recommended. No npm install is needed.

## Get the project

Install Git and [Node.js](https://nodejs.org/en/download), then open a terminal.

```sh
git clone https://github.com/Amir-kameel/openkm-swagger.git
cd openkm-swagger
node --version
node test.mjs
```

The tests run against a temporary simulator, even if a live URL is configured. Expect all 20 operations to pass. They do not verify your OpenKM installation.

Choose [local demo](#start-the-demo), [local access to OpenKM](#connect-to-a-real-openkm-installation), or [private Linux deployment](#deploy-on-a-private-linux-server). The full UI needs the Node server for `/mode` and the API routes. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) serves static files only.

## Start the demo

From PowerShell in this folder, run the following commands.

```powershell
$env:OPENKM_BASE_URL = ''
node server.mjs
```

Open [the local explorer](http://127.0.0.1:8766). Stop it with Ctrl+C. You can override the port with `$env:PORT = '8767'`. Run `node test.mjs` to exercise all operations against a separate temporary simulator on port 18765 through a local test proxy on port 18766.

### Walk through a candidate

1. Expand **List candidate folders** and click **Try it out** followed by **Execute**. C-1001 is a fictional existing profile with one sample PDF. Use its path to try the read and revision operations.
2. For a new profile, check the C-1002 path and create that folder. The OpenKM folder creation method consumes a raw path with a JSON content type. The UI strips surrounding JSON quotes before sending. Other OpenAPI clients may need this adjustment too.
3. Upload a small sample PDF to `/okm:root/HR/Candidates/C-1002/CV.pdf`. Save the folder UUID and the returned document UUID separately.
4. Attach `okg:candidate` to C-1002 using **Attach the candidate group**. In **Save candidate metadata**, change the node to C-1002 and edit the example ID and fields. Read them back using the same folder UUID. Use XML escaping for names containing special characters.
5. To revise C-1002, replace the C-1001 examples with its document UUID for checkout and check-in. Choose a second PDF and add a comment. If you abandon the change, cancel that checkout. Checkout is a state-changing GET. Avoid prefetch and automatic retries.
6. List history and retrieve either revision by the version name returned. For future matching, store the candidate ID, CV document UUID, CV version, job ID and job description revision together. The search endpoint retrieves documents. Semantic matching and scoring are outside this explorer.

The demo accepts sample data only. It shares ephemeral state between local tabs and clears it at process exit. Limits are 16 MiB per request and 64 MiB in aggregate file bytes. It simulates simple folder profiles, revisions, and filename and raw text filters. It has no real accounts, permission model, OCR, PDF text extraction or full search index. Treat response wrappers and version labels as illustrative.

## Connect to a real OpenKM installation

The live mode forwards only the documented methods and paths. All operations run with your supplied OpenKM permissions. Restrict the account to the appropriate HR subtree. The examples do not enforce folder boundaries on a live repository.

1. Check your installation's Swagger definition under `/OpenKM/services/rest/swagger.json`. Confirm the 6.3 methods, group names, version naming and JSON wrappers for your build.
2. Create an HR-restricted parent folder at `/okm:root/HR/Candidates` or change the example paths. Have an administrator merge the property-group element from [candidate-group.xml](candidate-group.xml) into the existing metadata definitions, preserving all other groups. If you already use candidate fields, use their internal names.
3. Run a second instance on a different port, replacing the example URL with your server's REST base.

```powershell
$env:OPENKM_BASE_URL = 'https://dms.example.org/OpenKM/services/rest'
$env:PORT = '8767'
node server.mjs
```

Open [the second instance](http://127.0.0.1:8767) and confirm **Live OpenKM** and the correct destination. Select **Authorize** to enter Basic credentials. Start with a read-only request in a test repository. Writes and checkout affect the actual server. Do not share generated curl commands or screenshots containing credentials or HR data. Use **Logout** in the authorization dialog when finished.

The explorer binds to 127.0.0.1 and uses a fixed upstream so the browser does not require cross-origin access. Use HTTPS for remote servers. HTTP is accepted for loopback development only. The server never stores credentials or logs request bodies. This is a local developer tool. Do not expose it as an HR portal.

## Deploy on a private Linux server

This example uses a trusted Linux host with systemd, SSH port forwarding, and a system-wide Node.js installation. It runs the explorer as a private developer service. OpenKM runs separately. Anyone using the host's loopback interface can reach the explorer, so use fictional files in demo mode.

### 1. Install the tested files

Run the [checkout and tests](#get-the-project) on the Linux host. From the repository directory, copy the committed files to a dedicated location.

```sh
command -v node
sudo install -d -m 0755 /opt/openkm-swagger
git archive HEAD | sudo tar -x -C /opt/openkm-swagger
```

### 2. Create the service

Save the following as `/etc/systemd/system/openkm-swagger.service`. Adjust `/usr/bin/node` if your system-wide Node executable is elsewhere. Start with an empty upstream URL for demo mode.

```ini
[Unit]
Description=OpenKM HR Swagger UI
After=network.target

[Service]
DynamicUser=yes
WorkingDirectory=/opt/openkm-swagger
ExecStart=/usr/bin/node /opt/openkm-swagger/server.mjs
Environment=PORT=8767
Environment=OPENKM_BASE_URL=
Restart=on-failure
NoNewPrivileges=yes
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
```

Start the service and check its mode on the host.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now openkm-swagger
sudo systemctl status openkm-swagger --no-pager
curl -fsS http://127.0.0.1:8767/mode
```

Expect `{"live":null}` in demo mode. If startup fails, check `sudo journalctl -u openkm-swagger -n 50 --no-pager`.

### 3. Open Swagger from your workstation

Replace the SSH user and host below. Run this on your workstation and keep the terminal open.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8767:127.0.0.1:8767 user@your-server
```

Visit [http://127.0.0.1:8767](http://127.0.0.1:8767). Use the same port for both ends of the tunnel because the server checks the browser's Host and Origin. If 8767 is busy, change the service port, both tunnel ports and the browser URL together. Leave the server port closed to public traffic.

### 4. Switch to a test OpenKM repository

Complete the [OpenKM preparation steps](#connect-to-a-real-openkm-installation). In the service file, change the empty URL line to `Environment=OPENKM_BASE_URL=https://dms.example.org/OpenKM/services/rest` using an address reachable from the Linux host. Keep credentials out of the URL and unit file.

```sh
sudo systemctl daemon-reload
sudo systemctl restart openkm-swagger
curl -fsS http://127.0.0.1:8767/mode
```

The mode endpoint reports the configured destination only. Reload the UI, confirm **Live OpenKM**, authorize and run **List candidate folders** to verify connectivity and read access. With a fictional test candidate, verify a PDF upload, metadata read-back, check-in and download of both revisions. Verify access separately with an account that should have no HR access before using real candidate data.

To update, run `git pull --ff-only` and `node test.mjs` in the checkout, repeat step 1 and restart the service. To stop the deployment, run `sudo systemctl disable --now openkm-swagger` and close the SSH tunnel with Ctrl+C.

## References

- [OpenKM REST examples](https://docs.openkm.com/okm-6.3-com/restful/)
- [Swagger on your OpenKM server](https://docs.openkm.com/okm-6.3-com/swagger/)
- [Metadata definitions](https://docs.openkm.com/okm-6.3-com/metadata/)
- [OpenKM REST endpoint implementations](https://github.com/openkm/document-management-system/tree/master/src/main/java/com/openkm/rest/endpoint)
- [Swagger UI](https://github.com/swagger-api/swagger-ui) is bundled under vendor with license and notices.
