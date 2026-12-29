# High Rise

A 3D city-building board game for 2 to 6 players. Roll, collect and trade your way across the city, one road, house and skyscraper at a time. Watch out for the Reaper.

![High Rise start screen](screenshot.jpg)

- Play against people, computers or any mix
- Three modes: **Classic**, **Blind** (the tiles stay hidden until you've placed your houses) and **Wild** (the city reshuffles every 10 turns)
- Three board sizes
- Share one computer, or use separate devices on the same wifi

## Download

Click the green **Code** button, choose **Download ZIP**, then unzip it. You need a modern browser. Without an internet connection the game still works, but uses a plainer font.

## Play on one computer

Double-click `index.html`. If several people are playing, the game tells you when to pass the screen.

## Play on separate devices (same wifi)

One person hosts. Only the host needs the download and [Python 3](https://www.python.org/downloads/) (3.9 or newer). Everyone else just needs a browser.

1. The host opens a terminal in the unzipped folder and runs:

   Mac or Linux:

   ```
   python3 serve.py
   ```

   Windows:

   ```
   py serve.py
   ```

2. The game opens in the host's browser. If the computer asks to allow incoming connections, allow it on private networks.
3. The host sets themselves and each person joining to **Person**, then clicks **Create a wifi game**.
4. Everyone else opens the address shown on the host's screen and types the 5-letter code.
5. The host clicks **Start the game**. Computers take any open spots.

Keep the terminal window and the host's game tab open, and keep the computer awake. Press Control+C in the terminal to stop.

### If someone can't connect

- Check that their device is on the same wifi, not cell data.
- Check that the host's firewall allows incoming connections for Python.
- If someone closed their tab and joins again with the code, the host has to let them back in.
- Some guest, school and work wifi stops devices from reaching each other. Try another network.

Use this on a network you trust. Messages between devices aren't encrypted, and the host's computer runs the game, so the host could look at everyone's cards.

## How to play

The full rules are under **Read the rules** on the start screen. In short:

- Everyone starts with two houses and two roads.
- Roll two dice. Hexagons showing that number pay everyone built on their corners. Doubles pay double.
- Spend meat, weed, crystals and bricks on roads, houses, skyscrapers and street cards.
- Roll a 7 and you move the Reaper, which shuts down a hexagon and pays only you.
- Go 1:30 without a click, tap or key press and your turn is skipped.
- The first to reach the points goal wins.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The page and its styling |
| `rules.js` | The rules and the computer players |
| `board.js` | The 3D city |
| `ui.js` | Buttons, menus and the lobby |
| `cards.js`, `sound.js` | Card art and sounds |
| `net.js`, `serve.py` | Play across devices |
| `three.min.js`, `OrbitControls.js` | Three.js r128, which draws the 3D city |
| `rules.test.js`, `serve.test.py` | Checks for the rules and the wifi server |

Built with [Three.js](https://threejs.org), used under the MIT license in `three.LICENSE`.
