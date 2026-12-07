# serial-plotter

Live serial data plots in your browser — no install, no Arduino IDE.

Connect a microcontroller (Arduino, ESP32, Raspberry Pi Pico, …) over USB and watch its sensor values plot live. Data never leaves your machine: everything runs locally in the page via the [Web Serial API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API).

**Live demo:** https://shunichi19990314-oss.github.io/serial-plotter/

## Features

- Live multi-channel line chart (canvas, up to 8 channels)
- Accepts plain numbers (`1.23, 4.56`), named channels (`temp:21.5,hum:63`), or a single value per line
- Baud rates from 9600 to 921600
- Pause / clear, raw serial log, CSV export of recorded samples
- Built-in simulator — try it with no hardware at all
- Zero dependencies, single page, works offline

## Usage

1. Open the [live demo](https://shunichi19990314-oss.github.io/serial-plotter/) in Chrome or Edge (desktop).
2. Click **Connect serial device**, pick your USB serial port, and choose the baud rate.
3. Send one sample per line from your device, for example:

```cpp
void loop() {
  Serial.print("temp:"); Serial.print(readTemp());
  Serial.print(",hum:"); Serial.println(readHumidity());
  delay(100);
}
```

Or use **Start simulator** to see it work without any hardware.

## Data format

| Line | Result |
| --- | --- |
| `1.23, 4.56` | channels `ch1`, `ch2` |
| `temp:21.5,hum:63` | channels `temp`, `hum` |
| `42` | single channel `ch1` |
| `t=123,v=5.1` | `=` works too |

Lines starting with `#` and blank lines are ignored. Mixed named/plain values on one line are rejected.

## Run locally

Just serve the folder (no build step):

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Tests

```sh
node --test parser.test.js   # 6 tests for the line parser
```

## Why this exists

The Arduino IDE's Serial Plotter only works inside the IDE, and most standalone serial plotters are desktop apps to install. This is a zero-install alternative that opens in a tab — handy for a quick sensor check on any machine.

## License

MIT
