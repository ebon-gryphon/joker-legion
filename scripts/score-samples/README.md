# 《破晓举旗》录音乐器

`field-ensemble.npz` 保存 72 个乐器单音，供项目内离线渲染普通战配乐。小号采用吐音和延音两种奏法，低音提琴使用拨奏，大提琴组使用跳弓。大鼓、响弦小鼓、通鼓、闭合踩镲及吊镲各有独立录音。不同力度与同力度的不同演奏 take 在力度和声源允许时交替使用。每个录音的来源仓库、版本、原始文件路径、Git blob、乐器和音高均可查阅。[逐项来源](takes.csv)

- VS Chamber Orchestra 2 Community Edition。录音署名 Sam Gossner、Simon Dalzell，采样切分署名 Elan Hickler / Soundemote。使用 CC0 1.0。[固定版本与许可](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e)
- Versilian Community Sample Library。使用该库的大鼓、小鼓、通鼓和踩镲录音，许可为 CC0 1.0。[固定版本与许可](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e)

原始录音转为单声道 PCM，滤除低频漂移，裁去起音前的静默并保留衰减，再以 32 kHz、16 位存入采样包。配器脚本按乐谱安排音高、时值、力度和声像，最后以 44.1 kHz 立体声输出。在项目根目录运行 `uv run scripts/compose-score.py battle` 即可重制。游戏只加载成品 MP3。[许可全文](CC0.txt)
