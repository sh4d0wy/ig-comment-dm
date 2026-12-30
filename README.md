# ig-comment-dm

When someone comments a keyword on your Instagram post, this sends them a private DM (a "private reply") with your link. Official API only, no dependencies, Node 18+.

## Setup
1. Creator/Business Instagram account. In developers.facebook.com create an app and add **Instagram API with Instagram Login**.
2. Add your account as a tester, generate a token with `instagram_business_manage_messages` and `instagram_business_manage_comments`.
3. Copy `.env.example` to `.env`, fill it in, then run: `node --env-file=.env server.js`
4. Expose it over HTTPS (deploy anywhere, or `ngrok http 3000` to test).
5. In the Meta app, Webhooks → Instagram: callback URL `https://<host>/webhook`, your `VERIFY_TOKEN`, subscribe to **comments**.

## Rules from Instagram
- One private reply per comment, within 7 days of the comment.
- Only works on people who commented; you can't DM anyone else this way.
- Development mode only works for accounts added as testers; other accounts need app review.

## Test
`npm test` covers keyword matching, de-duplication and signature checks. The live Meta calls (webhook handshake and Send API) are untested against the real service.
