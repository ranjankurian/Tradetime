# Tradetime

A live trading clock for the London Stock Exchange, NYSE and India (NSE/BSE), shown in your local time with a Madrid switch. It marks pre-market, regular and after-hours sessions plus exchange holidays and early closes.

Single static page: open `index.html` in a browser, or host it on any static host such as Netlify.

## Sign-in on Netlify

The Netlify site asks for a user ID and password (the browser's own sign-in window) before it shows anything, via `netlify/edge-functions/login.js`. Set two environment variables in Netlify under **Site configuration → Environment variables**, then redeploy:

- `TRADETIME_USER`
- `TRADETIME_PASSWORD`

Until both are set the site stays locked. The copy inside Claude is private to its owner and needs no extra sign-in.
