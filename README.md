# OpenKM 6.3 CE · HR Swagger UI

This local explorer covers 20 OpenKM REST operations. It includes Swagger UI 5.36.0, the OpenAPI 3.0.3 definition and a small in-memory simulator. Node.js 22 or newer is recommended. No npm install is needed.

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

## References

- [OpenKM REST examples](https://docs.openkm.com/okm-6.3-com/restful/)
- [Swagger on your OpenKM server](https://docs.openkm.com/okm-6.3-com/swagger/)
- [Metadata definitions](https://docs.openkm.com/okm-6.3-com/metadata/)
- [OpenKM REST endpoint implementations](https://github.com/openkm/document-management-system/tree/master/src/main/java/com/openkm/rest/endpoint)
- [Swagger UI](https://github.com/swagger-api/swagger-ui) is bundled under vendor with license and notices.
