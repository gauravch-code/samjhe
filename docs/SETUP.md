# Running it, and putting it online

Back to the [README](../README.md).

## How to run

You need [uv](https://docs.astral.sh/uv/) and a [Sarvam API key](https://dashboard.sarvam.ai).

1. Copy `.env.example` to `.env` and add your key.
2. Start the app:

   ```
   uv run uvicorn samjhe.main:app
   ```

3. Open http://localhost:8000 and choose "Try it with a made-up patient".

To check a language by ear, set `CACHE_TEST_DATA=1` in `.env` and open http://localhost:8000/listening. You hear each sentence, compare it with the English, and mark it right or wrong. This uses credits, about ₹3 to ₹5 for each language.

Run the tests, which use no credits:

```
uv run pytest
```

The storage tests run in memory. To run them on Postgres too, put the address of an empty test database in `TEST_DATABASE_URL`. The tests erase everything in it.

## Put it online

`render.yaml` sets the app up on [Render](https://render.com), which has a free plan. In Render, choose New, then Blueprint, pick this repository, and enter the values it asks for. It also makes a free database for the clinic's patients. Render deletes free databases about 30 days after they are made, so a real clinic needs a paid one. Without a database, everything is kept in memory and lost at each restart. Without `DOCTOR_SECRET`, every link stops working at each restart.

If `render.yaml` changes later, press **Manual sync** on the Blueprint's page. **Manual Deploy** only updates the code: it does not add new settings or the database, and nothing on the site tells you that they are missing. To check, look for `DOCTOR_SECRET` and `DATABASE_URL` under Environment.

Emails to doctors are optional. Make a free account at Brevo, confirm a sender address there, and set `BREVO_API_KEY` and `MAIL_FROM`. The free plan sends 300 a day. Render's free plan blocks ordinary email sending, so the app uses Brevo's web address instead. If the sender is a Gmail address, Brevo replaces it with one of its own, and the first emails can land in spam.

The voice helper is optional too. In Sarvam's Voice Agents, make an agent with the text of `prompts/helper.md`, with the variables `language_name` and `specialty`, and commit it. Put our greeting (`HELPER_HELLO`) into its translations, because those are spoken instead of what the app sends. Then set `VOICE_AGENT` to `organisation/workspace/agent` and `VOICE_AGENT_KEY` to a key from its own Settings: the usual Sarvam key does not work there.

Anyone can open the site, so it has two spending limits: ₹150 a day in total and ₹40 an hour for each visitor. Change them with `DAILY_LIMIT_RUPEES` and `VISITOR_LIMIT_RUPEES`. The amounts are estimates from list prices.
