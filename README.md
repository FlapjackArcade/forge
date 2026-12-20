# Forge

A private phone app for getting back into training and keeping it going: log workouts, follow a plan, chase your old bests, track your weight and progress photos, and level up as you go.

- **Today:** your level, this week's workouts, the next day of your plan with what you did last time, and a nudge when a part of you you're building falls behind.
- **Live workouts:** tick sets as you go, with last time and your best shown for each exercise, a rest timer that starts by itself, plate math for barbell lifts, and a "try 10 lb more" suggestion when you hit every rep last time.
- **Plans:** seven starter plans (Comeback, Legs catch-up, Climber strength, No gym needed, Fighter conditioning, Iron body, Long-limb mobility), your own plans, and **paste a plan** from any chat or note.
- **Progress:** weight and body measurements with charts and a goal line, strength charts per lift, a balance view of which parts you've trained, and progress photos with a then-and-now slider.
- **Wins:** XP and levels, a level for each part (legs, back, chest, shoulders, arms, grip, core, engine), week streaks, goals, a 12-week calendar and badges.
- **Old bests:** enter what you used to lift. Forge throws a party when you match it.
- **Form guides (1.1):** every one of the 160 exercises has an animated drawing with numbered cues, a "don't do this" picture where it matters, a front and back muscle map with the anatomy names, swap-in options, tips for tall, long-limbed lifters and a comeback starting weight worked out from your old best on the phone. Tap 🎯 on any exercise.
- **Looks (1.1):** nine looks, each with a day and night side: Ember, Steel, Jungle, Dusk, plus Anatomy, X-ray, Dojo, Iron and Lab with their own backdrop art and heading type.
- **Coach voice (1.1):** Warm, Drill (the default) or Raw, which swears. Plus a daily Lab note on the science of training.
- **Armor (1.1):** neck, shin and knuckle conditioning get their own stat, with an Iron body plan and a Long-limb mobility plan.

## Pasting a plan

One exercise per line. Lines that start with `Day` (or a weekday, or a `##` heading) start a new day. A `Plan:` line names it.

```
Plan: Leg comeback
Day: Legs A
Back squat 4x5 @ 135
Romanian deadlift 3x8-10
Plank 3x45s
Day: Upper A
Pull-ups 4x6
Run 20 min
```

Plans > Ask Claude copies a request in this same layout, so whatever comes back pastes straight in. Exercises Forge doesn't know yet are added as your own.
- **Summary for Flapjack Core (1.4.0-core.1):** More > Summary for Flapjack Core copies or saves a small summary for Morning Prep's Companion: the next day of your plan, what you finished today, your last session and this week's count. No weights, reps, body weight, measurements or photos. Making it changes nothing in Forge.

## Private by design

Everything stays on the phone, photos included. There is no account, no sign-in, no tracking and nothing is sent anywhere. Making this code public on GitHub shares the app's code only, never anyone's workouts, weight or photos. An optional 4-digit passcode is under More.

Back up under More > Back up (with or without photos), and restore the file the same way. Backups are plain JSON files that only this app reads.

## Install

1. Host the files on GitHub Pages (Settings > Pages > Deploy from a branch > `main` / root).
2. Open the site in Safari on iPhone, tap Share, then **Add to Home Screen**.
3. It works offline after the first open. Updates install themselves; More > Check for updates forces a look.

## Files

- `index.html`, `app.css`, `app.js`: the whole app, no build step and no libraries.
- `sw.js`: offline cache. Bump its `VERSION` with every release.
- `manifest.webmanifest`, `icons/`: home screen name and icon.
- `tests/core-summary.js`: checks the Flapjack Core summary (`node tests/core-summary.js . [path to Core app/health.js]` with jsdom installed).
- `tests/test1.js`: a jsdom smoke test (`node tests/test1.js .` with jsdom and fake-indexeddb installed).
