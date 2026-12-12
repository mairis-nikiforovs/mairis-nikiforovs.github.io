# Saderam V1

Open the admin page and player pages directly. The interface is in Latvian.

## Publishing on GitHub Pages

Commit `saderam/` and the root `.nojekyll` file, then push to `main`. This repository already publishes from `main` at the repository root. [GitHub Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

- [Admin](https://mairis-nikiforovs.github.io/saderam/admin/)
- [Player 1](https://mairis-nikiforovs.github.io/saderam/player1/)
- [Player 2](https://mairis-nikiforovs.github.io/saderam/player2/)
- [Player 3](https://mairis-nikiforovs.github.io/saderam/player3/)
- [OBS overlay](https://mairis-nikiforovs.github.io/saderam/overlay/)

Saderam uses the existing Firebase Realtime Database. If the admin page reports a database permission error, merge the `rules.saderam` entry from [database.rules.json](database.rules.json) into the project's existing rules. It opens `/saderam/game` for direct use. Anyone who can reach the game can read or write that branch.

## Running the show

- Open the admin page and select **Izveidot spēli** on the first run. In **Iestatījumi**, enter questions and player names and find each player's link. Clear a name and save to restore the default. You can save future questions during the game.
- In **Spēle**, open the next saved question. Phones receive it live. The admin panel shows each confirmed answer and wager and the total submission count.
- Close betting, then choose the correct option. The correct answer and the updated score appear on each phone. Repeat for all 15 questions, then select **Pabeigt spēli** for the final standings.
- **Atiestatīt spēli** in **Iestatījumi** returns everyone to 3,000 points and keeps saved questions and player names. It clears the current game and results.

Players submit one answer and stake per question. A correct answer returns twice the stake, so the balance rises by the stake. An incorrect answer deducts the stake. A missed submission leaves the balance unchanged. The minimum is rounded up and the maximum is rounded down to keep whole-point bets inside the percentage limits. The round caps are 20%, 30%, and 50%, with a 5% minimum throughout.

If the host selects the wrong correct answer, **Atcelt atbildi un atjaunot punktus** reverses that question's score changes and returns to locked betting. The submitted bets stay in place, and the host can choose the correct answer again. Undo is available until the next question is opened or the game is finished.

## OBS overlay

In admin **Iestatījumi**, use **Importēt jautājumus no JSON** to paste an array such as `[{"question":"Vai tas izdosies?","answer1":"Jā","answer2":"Nē"}]`. The first item replaces the next unopened question, and subsequent items fill the following slots, up to 15 total questions. Already opened questions and slots outside the imported range are preserved. Save any editor changes before importing. Every object must have exactly these three string fields; question text is limited to 400 characters and each answer to 160. The entire array is validated before anything is saved.

Add `/saderam/overlay/` as a Browser Source at **1920 × 1080**. You can also find the URL under **Iestatījumi** in the admin panel. Stack the Browser Source above the three camera sources. Crop and position the cameras as follows. The overlay rounds their corners. [OBS Browser Source settings](https://obsproject.com/kb/browser-source)

| Camera | X | Y | Width | Height |
| --- | ---: | ---: | ---: | ---: |
| Player 1 | 48 | 476 | 592 | 560 |
| Player 2 | 664 | 476 | 592 | 560 |
| Player 3 | 1280 | 476 | 592 | 560 |

The overlay shows the live question, options, name, and balance for each player. While betting is open, a submitted bet shows a checkmark beside the name and a masked wager (`•••`) below the score. The choice and wager appear only when the host locks betting. When the host reveals the answer, each submitted choice turns green or red, the totals count up or down, and the signed wager appears briefly. The question, answers, progress counters, and wager statuses fade between questions.

For local testing, run `python3 -m http.server 8000` from the repository root and open `http://localhost:8000/saderam/`. The local pages use the same Firebase project as the published pages.
