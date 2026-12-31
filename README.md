# RockSense

Read the rock. Know when to stop.

A phone app for farmers paying for a borewell by the foot. A helper logs the rock as it comes out of the hole. The AI gives the chance of water in the next 100 feet, says continue or stop, and compares the driller's billed length with the log.

Try the app: https://tharun99856.github.io/RockSense/

## Run it

Needs Node.js. From this folder:

    npm start

Then open http://localhost:4174. The first screen is a made-up example that the AI works out live.

## Test it

    npm install
    npm test
    npm start                 # leave running, then in a second window:
    node research/flow.js     # walks through the app in a real browser (uses Google Chrome on Windows)

## Rebuild the rock model

Needs Python with pandas and scikit-learn.

    python research/fetch_bc.py      # downloads the public well logs (20 MB)
    python research/read_logs.py     # turns drillers' notes into simple layers
    node research/rock_rows.js       # one row per 100 ft, using only what was known by then
    python research/train_rock.py    # trains on wells from 2000 to 2014, tests on 2015 onwards
    python research/length_check.py  # false alarms of the length check
    node research/publish.js         # puts the results in the app
    node documents/shots.js && node documents/report.js   # the report (app must be running)

`fetch_maine.py` and `backtest.js` repeat the separate test of the neighbour model.

## Folders

- `app/`: the whole website, including the report. `js/rock.js` is the rock model, `js/length.js` the length check.
- `tests/`: automatic checks
- `research/`: training and testing on real wells
- `documents/`: the script that writes the report

## Limits

- The rock model learned from wells in Canada. It has not been tested on Indian rock.
- The rock adds a small gain. Nearby borewells do most of the work.
- Naming the rock is left to the helper. The photo tool only measures rusty brown.
- The bill reader was tested on sample bills, not real handwriting.
- The Telugu wording needs a check by native readers.
- No farmer should rely on the advice until a village pilot passes.

## Data and licences

- Contains information licensed under the Open Government Licence - British Columbia (GWELLS).
- Maine Geological Survey, Water Well Database.
- [Tesseract.js](https://github.com/naptha/tesseract.js) and the Anek Telugu font. Licences are in `app/vendor/`.

RockSense grew out of "Learning from Dry Borewells", an entry in the NeuraViz AI Challenge 2026-27.
