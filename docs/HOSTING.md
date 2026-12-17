# Put CALL TO FIX on your own hosting (c2f.trymaxmv.com)

This guide is for a DirectAdmin hosting account that has **Setup Node.js App** (CloudLinux). It takes about 30 minutes the first time.

You need:
- the file **call-to-fix-hosting.zip** (about 84 MB);
- a free **Neon** account for the database, because the hosting only offers MySQL/MariaDB and CALL TO FIX needs PostgreSQL.

How it fits together: your hosting runs the website and the app; Neon (in Singapore) stores the data.

---

## Step 1. Create the database on Neon (5 minutes)
1. Go to https://neon.tech and sign up (signing in with Google or GitHub is fine).
2. Create a project. Name it `call-to-fix`, choose PostgreSQL **16 or newer**, and pick the region **AWS Asia Pacific (Singapore)**.
3. On the project dashboard choose **Connect**.
4. Turn **Connection pooling off** (the app needs a direct connection), then copy the connection string. It looks like
   `postgresql://neondb_owner:xxxxxxxx@ep-something.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
5. Keep it somewhere private. It contains the database password, so don't paste it into chat or email.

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
| `DATABASE_URL` | the Neon connection string from Step 1 |
| `JWT_SECRET` | a long random text of at least 32 characters. You never need to type it again, so make it long, e.g. press random keys for two lines. |
| `PUBLIC_WEB_URL` | `https://c2f.trymaxmv.com` |
| `ADMIN_EMAIL` | the email you'll log in with as Owner |
| `ADMIN_PASSWORD` | a password for that login (at least 8 characters, with a letter and a number) |

Choose **Create**. Do **not** press "Run NPM Install"; everything the app needs is already in the zip.

The first start takes about a minute. It creates the tables in Neon, adds the standard settings, and creates your Owner login.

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
- "Set DATABASE_URL and JWT_SECRET" in the log: a variable is missing or misspelt in Step 3.
- A database error: check the Neon string was copied whole, and that pooling was off. The app reaches Neon over the normal web port (443), because many hosts block the database port 5432.
- The page shows "Incorrect application" or a 503: in Setup Node.js App, press **Restart** and wait a minute.
- The app needs about **400 MB of memory**. If your hosting plan allows less, it will keep stopping. Check **Resource usage** in DirectAdmin.

## Updating to a new version
1. In Setup Node.js App press **Stop**.
2. In File Manager, inside `call-to-fix`, delete only `app.js` and the `ctf` folder. Keep `logs` and `uploads` (uploaded photos live there).
3. Upload and extract the new zip in the same place.
4. Press **Start**. Database changes are applied automatically.

## Good to know
- Uploaded photos and videos are kept on your hosting in `call-to-fix/uploads`. Include that folder in your hosting backups.
- The Neon free plan includes daily backups for a short time; check Neon's plan page for current limits.
- The free Render test site keeps working separately for testing.
- Emails and WhatsApp messages are not sent yet (Stage 6).
