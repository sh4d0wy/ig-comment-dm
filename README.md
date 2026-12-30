# ig-comment-dm

When someone comments a keyword on your Instagram post, or DMs it to you (message requests from non-followers included), this sends them a DM with your link. Official API only, no dependencies, Node 18+.

## Setup
1. Creator/Business Instagram account. In developers.facebook.com create an app and add **Instagram API with Instagram Login**.
2. Add your account as a tester, generate a token with `instagram_business_manage_messages` and `instagram_business_manage_comments`.
3. Copy `.env.example` to `.env`, fill it in, then run: `node --env-file=.env server.js`
4. Expose it over HTTPS (deploy anywhere, or `ngrok http 3000` to test).
5. In the Meta app, Webhooks → Instagram: callback URL `https://<host>/webhook`, your `VERIFY_TOKEN`, subscribe to **comments** and **messages**.

## Follower-only
Set `REQUIRE_FOLLOW=1` and DM senders who don't follow you get `NOT_FOLLOWING_MESSAGE` instead of the link (they can send the keyword again after following). It uses the User Profile API field `is_user_follow_business`. Applies to DMs only, not comment replies.

## Comments made before the webhook was running
`node --env-file=.env backfill.js` lists keyword comments (last 7 days, latest 25 posts) that haven't been answered. Add `--send` to DM them. It shares `handled.txt` with the server, so nobody gets two messages.

## One post only
Set `POST_ID=<media id>` to answer comments on that post only. It applies to the server and to `backfill.js` (which then skips scanning your other posts). DMs aren't tied to a post, so they're unaffected. Find the media ID with `me/media` in the Graph API explorer, or from the dry run's post listing.

## Rules from Instagram
- One private reply per comment, within 7 days of the comment.
- DM replies must be sent within 24 hours of their message.
- Only works on people who commented; you can't DM anyone else this way.
- Development mode only works for accounts added as testers; other accounts need app review.

## Test
`npm test` covers keyword matching, de-duplication and signature checks. The live Meta calls (webhook handshake and Send API) are untested against the real service.
