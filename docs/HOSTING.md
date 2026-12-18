# Put CALL TO FIX on your own hosting (c2f.trymaxmv.com)

This guide is for a DirectAdmin hosting account that has **Setup Node.js App** (CloudLinux) and MySQL/MariaDB databases. It takes about 30 minutes the first time.

You need the file **call-to-fix-hosting.zip** (about 85 MB). Everything, including the database, runs on your own hosting.

---

## Step 1. Create the database (3 minutes)
1. In DirectAdmin open **MySQL Management** (it may be called **Databases**).
2. Under **Create Database**, click **Advanced mode**.
3. Database name: `ctf`. Username: `ctf`. Type a password, or click generate, and copy it into a private note. It should be at least 12 characters.
4. Click **Create**. DirectAdmin adds your account prefix, so the database and the user are both called something like `u64848_ctf`. Note the full names.

## Step 2. Upload the files (10 minutes)
1. In DirectAdmin open **File Manager**.
2. In your home folder (the top level, **not** inside `public_html` or `domains`), create a folder named `call-to-fix`.
3. Open it, choose **Upload**, and upload `call-to-fix-hosting.zip`.
4. Select the zip and choose **Extract**. You should now see `app.js` and a folder `ctf` inside `call-to-fix`.
5. Delete the zip to save space.

## Step 3. Create the Node.js app
In DirectAdmin open **Setup Node.js App** → **Create application** and fill in:

| Field | Value |
|---|---|
| Node.js version | **22.23.5** |
| Application mode | **Production** |
| Application root | `call-to-fix` |
| Application URL | `c2f.trymaxmv.com` (leave the path after it empty) |
| Application startup file | `app.js` |

Then, in the **Environment variables** section of the same page, add these (choose **Add variable** for each):

| Name | Value |
|---|---|
| `DB_NAME` | the full database name from Step 1, e.g. `u64848_ctf` |
| `DB_USER` | the full database user from Step 1, e.g. `u64848_ctf` |
| `DB_PASSWORD` | the database password from Step 1 |
| `JWT_SECRET` | a long random text of at least 32 characters. You never need to type it again, so make it long, e.g. press random keys for two lines. |
| `PUBLIC_WEB_URL` | `https://c2f.trymaxmv.com` |
| `ADMIN_EMAIL` | the email you'll log in with as Owner |
| `ADMIN_PASSWORD` | a password for that login (at least 8 characters, with a letter and a number) |

Choose **Create**. Do **not** press "Run NPM Install"; everything the app needs is already in the zip.

The first start takes about a minute. It creates the tables in your database, adds the standard settings, and creates your Owner login.

## Step 4. Turn on HTTPS
1. In DirectAdmin open **SSL Certificates** for `c2f.trymaxmv.com`.
2. Choose **Free & automatic certificate from Let's Encrypt**, tick the domain (and `www.` if listed), and save.
3. Logins only work over `https://`, so this step is needed.

## Step 5. Keep the app awake (2 minutes)
The hosting puts idle apps to sleep, which would pause the daily reminders. A small cron job keeps it awake.
1. Open **Cron Jobs** → **Create cron job**.
2. Set Minute `*/5`, and Hour, Day of month, Month, Day of week all `*`.
3. Command:
   `curl -s -o /dev/null https://c2f.trymaxmv.com/api/v1/public/business`
4. Save.

## Step 6. Check it works
1. Open https://c2f.trymaxmv.com. The CALL TO FIX home page should load.
2. Choose **Login** and sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`. You land on the workshop dashboard.
3. Under **Settings**, fill in the business phone, email, WhatsApp and address.
4. You can now remove `ADMIN_PASSWORD` from the environment variables if you like. The login stays. Changing it later in the panel does **not** change your password; use the app's own password change for that.

## If something goes wrong
- In File Manager open `call-to-fix/logs/startup.log`. It shows each start-up step and any error. `api.log` has the app's detailed log.
- "Set DB_NAME, DB_USER, DB_PASSWORD and JWT_SECRET" in the log: a variable is missing or misspelt in Step 3.
- "Access denied" in the log: the database user or password is wrong, or the user is not linked to the database in MySQL Management.
- The page shows "Incorrect application" or a 503: in Setup Node.js App, press **Restart** and wait a minute.
- The app needs about **400 MB of memory**. If your hosting plan allows less, it will keep stopping. Check **Resource usage** in DirectAdmin.

## Updating to a new version
1. In Setup Node.js App press **Stop**.
2. In File Manager, inside `call-to-fix`, delete only `app.js` and the `ctf` folder. Keep `logs` and `uploads` (uploaded photos live there).
3. Upload and extract the new zip in the same place.
4. Press **Start**. Database changes are applied automatically.

## Good to know
- Uploaded photos and videos are kept on your hosting in `call-to-fix/uploads`. Include that folder in your hosting backups.
- Your data is in the `u64848_ctf` database. Include it in your hosting backups; phpMyAdmin can also export it.
- The free Render test site keeps working separately for testing.
- Emails and WhatsApp messages are not sent yet (Stage 6).
