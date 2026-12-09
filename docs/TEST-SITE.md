# Free test website (Render)

A test copy of CALL TO FIX you can open on any phone or computer, with test data only.

## Set it up (once, about 10 minutes)
1. Go to https://render.com and choose **Get Started**, then **Sign in with GitHub** (use the GitHub account that owns `aMujey/CALL-TO-FIX`).
2. In the Render dashboard choose **New** → **Blueprint**.
3. Connect GitHub when asked and allow Render to see the `CALL-TO-FIX` repository. Select it.
4. Render reads `render.yaml` and shows a database and a web service. It asks for **DEMO_PASSWORD**: type a password with at least 8 characters, including a letter and a number. Write it down.
5. Choose **Apply** (or **Deploy Blueprint**). The first build takes about 10 minutes.
6. When the service shows **Live**, open its address (it looks like `https://calltofix-test.onrender.com`).

## Demo logins (all use your DEMO_PASSWORD)
| Who | Email | Opens |
|---|---|---|
| Owner / admin | owner@demo.calltofix.mv | Workshop dashboard |
| Technician | tech@demo.calltofix.mv | Technician portal (try it on your phone) |
| Customer | customer@demo.calltofix.mv | Customer portal, with a demo motorbike |

You can also register as a new customer from the website.

## Good to know
- Free sites sleep after about 15 minutes without visitors; the first page then takes up to a minute to load.
- Uploaded photos are lost when the test site restarts. Render's free database is time-limited. Both are fine for testing.
- Every push to `main` updates the test site automatically.
- Emails and WhatsApp messages are not sent yet (Stage 6).
