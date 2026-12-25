# Tennis Elbow Hub partner API (v1)

Live answers for the XKT Tour site and bot. You ask one question, you get one answer. There is nothing to download.

## Rules

- **Do not store the answers**: no database, no files, no logs of the content. Ask again when you need it again.
- Ask only when a person needs the answer. No loops over lists of names.
- You may show an answer to the person who asked, with credit and a link to Tennis Elbow Hub. `playing_now` and match times are for tour organisers only.
- Use the key from your server only, in a header: `X-API-Key: <key>`. Never in a URL, a web page or a repository. If it leaks, tell us and we replace it.
- We can switch the key off if these rules are not followed.

**Limits:** 200 questions a day, at most 60 a minute, and at most 20 of them to `/nearby`. Over that you get `429`.

Base URL: `https://api.tenniselbowhub.live/api/partner/v1`. Times are UTC in ISO 8601.

```bash
curl -G -H "X-API-Key: $TEHUB_API_KEY" --data-urlencode "name=J.Sinner" \
  https://api.tenniselbowhub.live/api/partner/v1/player
```

## One player: `GET /player?name=...`

For entry limits, the level of a new player, and no-shows. Exact name, upper or lower case, URL-encoded.

```json
{
  "name": "Ann",
  "playing_now": false,
  "ambiguous": false,
  "elo": 1400,
  "last_seen_at": "2026-12-24T21:37:05Z",
  "candidates": [
    {"elo": 1400, "last_seen_at": "2026-12-24T21:37:05Z", "matches": 31}
  ],
  "recent_matches": [
    {
      "finished_at": "2026-12-24T21:37:05Z",
      "score": "4/6 3/6",
      "elo": 1400,
      "opponent_elo": 1600,
      "opponent_is_bot": false,
      "doubles": false,
      "mod": "xkt",
      "surface": "Clay Court"
    }
  ]
}
```

- `elo` is the ELO **before** the last singles match seen, so the game may already show a different one. In a test on 11,373 lookups, half were within 11 points of the next value and 9 in 10 within 29.
- `recent_matches` holds the last 5 at most, newest first. In singles, `score` starts with the player you asked for. Opponents are not named.
- `score` is the last one seen. About 1 match in 10 stops one game short of the end of the set. Matches with fewer than 5 games are not recorded.
- `playing_now` is `true` while the name is in a started match, and `null` when we cannot tell. Waiting in a room does not count.
- `mod` is `xkt`, `wtsl` or `vanilla`, and can be `null` in matches before 28 August 2026.

### A name is not a person

Anyone can play as `J.Sinner`. When a name was seen at ELOs more than 200 apart in its last 90 days, `ambiguous` is `true`, `elo` is `null`, and `candidates` lists each likely player, latest first. `recent_matches` can then mix several people. In about 1 lookup in 150, the next player using a name was more than 200 points away and nothing warned of it.

- **Entry limits:** if the ELO is close to the limit, old or ambiguous, ask the player for a screenshot. Do not refuse them on this alone.
- **No-shows:** a match under the same name does not prove it was the same person. Ask first.

## Opponents of a similar level: `GET /nearby?elo=1450`

Up to 10 players seen in the last 30 days, closest ELO first.

```json
{"players": [{"name": "Ann", "elo": 1452, "last_seen_at": "2026-12-24T19:52:49Z", "ambiguous": false}]}
```

## When people play: `GET /hours`

Average number of matches that end in each hour of the day, Italian time, over the last 30 days. It changes slowly: once a day is enough.

```json
{"timezone": "Europe/Rome", "days": 30, "hours": [{"hour": 0, "matches_per_day": 12.6}]}
```

`hours` always has 24 entries.

## Errors

| Code | Meaning |
|---|---|
| `401` | Missing, wrong or revoked key |
| `404` | That name has not been seen online, or it is a bot |
| `422` | Missing or invalid parameter |
| `429` | Over a limit. The daily one resets 24 hours after your first question |
