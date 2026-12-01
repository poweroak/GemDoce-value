# GemDoce-value

**[Open the calculator](https://poweroak.github.io/GemDoce-value/)** · 中文 / English

A companion calculator for our cost–utility study of intravesical gemcitabine–docetaxel versus BCG in BCG-naïve patients with high-risk non-muscle-invasive bladder cancer.

The deterministic model estimates five-year costs and quality-adjusted life-years (QALYs) from the Chinese healthcare-system perspective. Patients at very high risk are excluded. Costs are reported in source-year CNY, without adjustment to a common price year.

The calculator allows changes to comparative evidence, BCG schedules, drug prices, willingness to pay and conditional probabilities of direct radical cystectomy after recurrence. Results include costs, QALYs, incremental net monetary benefit and decision thresholds.

Study methods, assumptions and references are described in [Model and sources](https://poweroak.github.io/GemDoce-value/#methods).

## Contact

Dr. Liliang Li  
Daqing Oilfield General Hospital, China  
[lllmed2006@gmail.com](mailto:lllmed2006@gmail.com)

<details>
<summary>中文简介</summary>

本工具配套于我们的 Gem/Doce 与 BCG 成本效用研究，适用于 BCG 初治高危非肌层浸润性膀胱癌患者，不含极高危患者。模型采用确定性分析，从中国卫生系统视角估计五年成本和质量调整生命年（QALY）。费用按各来源年份的人民币金额计，未统一调整至同一价格年份。

网页支持中英文切换，可调整比较证据、BCG 疗程、药价、支付意愿，以及复发后直接行根治性膀胱切除术的条件概率。研究方法、参数定义和文献见[模型与来源](https://poweroak.github.io/GemDoce-value/#methods)。

联系单位：大庆油田总医院，中国。

</details>

<details>
<summary>Run locally / 本地运行</summary>

Place the website files in a folder named `GemDoce-value`. From its parent directory, run:

将网页文件放入名为 `GemDoce-value` 的文件夹，在其上一级目录运行：

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [http://127.0.0.1:8000/GemDoce-value/](http://127.0.0.1:8000/GemDoce-value/).

</details>
