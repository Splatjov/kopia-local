# Third-party notices

## Drawably

Copyright (c) 2026 Daniel Belyi. Licensed under the MIT License. Source: <https://github.com/Danilaa1/drawably>.

## Expo Google Fonts packages

The `@expo-google-fonts/work-sans` and `@expo-google-fonts/spectral` packages are copyright (c) 2020 Expo and distributed under the [MIT License](./assets/fonts/LICENSE-Expo-Google-Fonts-MIT.txt). The font files in these packages are licensed separately under the SIL Open Font License, Version 1.1:

- Work Sans, copyright 2019 The Work Sans Project Authors. See the [Work Sans license](./assets/fonts/LICENSE-Work-Sans-OFL-1.1.txt).
- Spectral, copyright 2017 The Spectral Project Authors. See the [Spectral license](./assets/fonts/LICENSE-Spectral-OFL-1.1.txt).

## Roboto and Roboto Mono

`assets/fonts/Roboto-Regular.ttf` is copyright 2011 Google Inc. `assets/fonts/RobotoMono-Regular.ttf` is copyright 2015 The Roboto Mono Project Authors (<https://github.com/googlefonts/robotomono>). Both fonts are licensed under the Apache License, Version 2.0; the full text is in [`assets/fonts/LICENSE-Apache-2.0.txt`](assets/fonts/LICENSE-Apache-2.0.txt).

## Sketchy Icons

The hand-drawn interface icons use `@sketchyicons/react-native` by Julien Montagne, licensed under the MIT License. Their geometry is derived from Lucide Icons 1.27.0, copyright (c) 2026 Lucide Icons and Contributors and licensed under the ISC License. Some Lucide geometry derives from Feather Icons, copyright (c) 2013-present Cole Bemis and licensed under the MIT License. Source: <https://sketchyicons.com/react-native>.

## On-device engine libraries

- Cheerio, copyright (c) 2022 The Cheerio contributors, MIT License. Source: <https://github.com/cheeriojs/cheerio>.
- parse5 and parse5-htmlparser2-tree-adapter, copyright (c) 2013-2019 Ivan Nikulin, MIT License. Source: <https://github.com/inikulin/parse5>.
- tough-cookie, copyright (c) 2015 Salesforce.com, Inc., BSD 3-Clause License. Source: <https://github.com/salesforce/tough-cookie>.
- fetch-cookie by Val (<https://val.codejam.info>), released into the public domain under the Unlicense. Source: <https://github.com/valeriangalliat/fetch-cookie>.
- @noble/hashes, copyright (c) 2022 Paul Miller, MIT License. Source: <https://github.com/paulmillr/noble-hashes>.

Parts of `src/engine/` are adapted from the KOPIA project, licensed under the GNU Affero General Public License v3.0.

## Expo project and module templates

The initial project scaffold was generated from an Expo template:

> The MIT License (MIT)
>
> Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

KOPIA Local's own code is licensed under the GNU Affero General Public License v3.0; see [`LICENSE`](./LICENSE).

## Campus timetable extracts

The timetable data in `src/engine/campus-gtfs.json` is separate from the software license. KOPIA Local filters the [Transitous source archives](https://github.com/public-transport/transitous/blob/main/feeds/de.json) by station and line, converts times to seconds and compacts service calendars. Data providers do not endorse the app.

- [VBN and Connect Fahrplanauskunft GmbH](https://www.vbn.de/service/entwicklerinfos/open-data-und-open-service) supply the bus timetable and GTFS-Realtime predictions. The VBN extract and adapted predictions are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [DELFI e.V.](https://www.mobilitaetsdaten.nrw/api/ckan/en/dataset/deutschlandweite-sollfahrplandaten-gtfs) supplies the national GTFS timetable used for RS1. The rail extract is available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Automatic refresh uses the VBN archive referenced above and [GTFS.de regional trains](https://gtfs.de/en/feeds/de_rv/) from GTFS für Deutschland, Daten bereitgestellt von DELFI e.V., under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app extracts RS1 service days and derives destination names from terminal stops.
