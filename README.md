# GemDoce-value

初始 Gem/Doce 与 BCG 的五年确定性成本效用研究工具，采用中国卫生系统视角。研究对象是既往未接受 BCG 的高危非肌层浸润性膀胱癌患者，排除极高危疾病。完整界面可选中文或 English。切换语言会保留当前模型参数和结果。

This deterministic five-year cost–utility calculator compares initial intravesical Gem/Doce with BCG from the Chinese healthcare-system perspective. The modeled population includes BCG-naïve patients with high-risk non-muscle-invasive bladder cancer and excludes very-high-risk disease. The full interface is available in Chinese and English. Switching languages preserves the current model inputs and results.

从[概览](./#home)进入[运行模型](./#run-model)。[决策阈值](./#thresholds)提供药价阈值与条件 RC 两个子视图。运行模型的[指标定义与解读](./#run-model/interpretation)说明三项增量与所选 WTP 的关系。研究依据、比较情景与限制见[模型与来源](./#methods)。增量按每名治疗启动者计算，方向为 Gem/Doce 减 BCG。费用采用各来源报告年份的人民币金额，未统一调整至同一价格年份。

Start in [Overview](./#home) or [Run model](./#run-model). Explore [price and conditional RC thresholds](./#thresholds), open [Metric definitions and interpretation](./#run-model/interpretation) under the model results, or consult the [model and sources](./#methods). Differences are reported per person starting treatment and calculated as Gem/Doce minus BCG. Costs are expressed in CNY as reported in each source year, without adjustment to a common price year.

[联系作者 / Contact](./#methods/contact)

## 本地预览 / Local preview

在空白预览目录下新建 `GemDoce-value` 子目录，放入此静态包的全部文件。在其父目录运行以下命令。Place the files in a folder named `GemDoce-value` inside an empty preview directory. From its parent directory run

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

[打开概览 / Open overview](http://127.0.0.1:8000/GemDoce-value/)
