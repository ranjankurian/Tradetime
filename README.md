# Tradetime

A live trading clock for the London Stock Exchange, NYSE and India (NSE/BSE), shown in your local time with a Madrid switch. It marks pre-market, regular and after-hours sessions plus exchange holidays and early closes.

Single static page: open `index.html` in a browser, or host it on any static host such as Netlify.

## Your IBKR positions

The clock, index prices and holiday calendar are public. The **My IBKR positions** section asks for a user ID and password first.

- Inside Claude, the page reads positions through your Interactive Brokers connector. That copy is private to you, so it needs no extra sign-in.
- On Netlify, `netlify/functions/positions.mjs` checks the user ID and password, reads your holdings from an IBKR Flex Query, and adds live prices and day change from Yahoo Finance. Holdings update when IBKR generates a new statement, which is usually once a day.

Set these in Netlify under **Site configuration → Environment variables**, then redeploy:

| Variable | What it is |
| --- | --- |
| `TRADETIME_USER` | The user ID for the positions sign-in |
| `TRADETIME_PASSWORD` | The password for the positions sign-in |
| `IBKR_FLEX_TOKEN` | Flex Web Service token (IBKR Client Portal → Performance & Reports → Flex Queries → Flex Web Service Configuration) |
| `IBKR_FLEX_QUERY_ID` | ID of an Activity Flex Query that includes the **Open Positions** section |
