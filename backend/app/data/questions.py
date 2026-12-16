"""语脉 · 中文情景融合测评题库（v2：16 题池，每次随机抽 8 题）。

题库真相源：docs/QUESTION_BANK_V2.md。
- 对外返回 `prompt_zh` / `text_zh`，并保留空的 `prompt_en` / `text_en` 兼容 v1。
- `subs` / `mbti` 为服务端评分元数据，不返回前端。
- A→D 整体对应「高开口意愿/高流利自信」到「回避口语/倾向文字」。
"""

from __future__ import annotations

import random

QUESTIONS_VERSION = "v2"
TOTAL_POOL = 16
DEFAULT_COUNT = 8

# A→D 的英语分项贡献（词汇 / 情景理解 / 表达准确度，0~10）
_DEFAULT_SUBS: dict[str, dict[str, int]] = {
    "A": {"vocab": 8, "comprehension": 9, "expression": 10},
    "B": {"vocab": 10, "comprehension": 9, "expression": 7},
    "C": {"vocab": 5, "comprehension": 5, "expression": 4},
    "D": {"vocab": 3, "comprehension": 4, "expression": 2},
}

# (id, scenario, prompt_zh, [(key, text_zh)], [A/B/C/D 的 MBTI 四字母倾向])
_RAW_QUESTIONS: list[tuple[str, str, str, list[tuple[str, str]], list[str]]] = [
    (
        "q1",
        "校园英文vlog任务",
        "学校发起校园英文短视频征集，需要你拿着镜头边走边即兴介绍校园风景，没有提前写稿，随机发挥，你会怎么做？",
        [
            ("A", "立刻开拍！想到什么直接英文输出，就算卡壳、说错也继续往下录制"),
            ("B", "先在脑子里快速构思介绍要点，在手机备忘录敲出关键词，准备好了再开拍"),
            ("C", "一想到路人可能听到我说英语就紧张，尽量减少出镜发言时长，多拍空镜头"),
            ("D", "直接放弃出镜，选择负责剪辑、找背景音乐，完全不进行口头录制"),
        ],
        ["ENFP", "ISTJ", "ISFP", "INTJ"],
    ),
    (
        "q2",
        "奶茶店英文点单挑战",
        "校内新开一家主题奶茶店，设置英文点单活动：必须全程英文下单才能领取优惠，排队马上轮到你了！",
        [
            ("A", "自信上前，主动和店员唠额外话题，顺便问问新品推荐"),
            ("B", "可以顺利完成点单，但只回答店员提问，不会多说多余的话"),
            ("C", "只能蹦出简单单词，一旦句子稍微复杂就想切换中文"),
            ("D", "悄悄换到队伍最后面，或者直接放弃这次优惠，不想开口"),
        ],
        ["ESFJ", "ISTJ", "ISFP", "ISTP"],
    ),
    (
        "q3",
        "线上国际语伴连麦",
        "平台为你匹配一位海外语伴，约定今晚线上闲聊交流文化，开启视频前你的状态？",
        [
            ("A", "期待拉满！提前想好一堆感兴趣话题，迫不及待开启聊天"),
            ("B", "简单构思几个话题预案，不做长篇稿子，平稳聊天就好"),
            ("C", "反复担心听不懂对方，不断查找单词，内心压力很大"),
            ("D", "想要取消本次连麦，更愿意只用文字和对方沟通"),
        ],
        ["ENFP", "INTJ", "INFP", "INTP"],
    ),
    (
        "q4",
        "校园英文剧本杀",
        "班级组织英文剧本杀，所有角色台词必须使用英文，拿到角色卡时你的想法？",
        [
            ("A", "优先抢主线人物，台词最多的角色，尽情演绎"),
            ("B", "挑选中等戏份角色，愿意开口，但不想成为全场焦点"),
            ("C", "选择背景NPC，台词极少，大部分时间只需要旁观"),
            ("D", "直接选择不参与剧本环节，当旁观者"),
        ],
        ["ESTP", "ESTJ", "ISFP", "ISTP"],
    ),
    (
        "q5",
        "校园英文广播投稿",
        "校园广播站面向学生征集英文短播报，投稿通过就需要你去到广播室录音播出，全校都可以收听到。",
        [
            ("A", "主动撰写稿件并且报名录音，很乐意听到自己的英文在校园播放"),
            ("B", "愿意写英文稿件，但希望由别人代为朗读录音"),
            ("C", "有想法写稿，但一想到自己声音播出就犹豫，最后放弃投稿"),
            ("D", "完全不考虑，不希望自己的英文语音对外播放"),
        ],
        ["ENFJ", "ISTJ", "INFJ", "INTJ"],
    ),
    (
        "q6",
        "多人线上英文小游戏",
        "社团举办线上英文你画我猜，需要用英文描述画面让队友猜词。",
        [
            ("A", "积极描述，脑洞大开，主动带动整局游戏节奏"),
            ("B", "轮到自己的时候正常描述，不主动抢发言机会"),
            ("C", "害怕描述出错，尽量等待其他队友发言"),
            ("D", "全程只打字，拒绝语音发言"),
        ],
        ["ESFP", "ESTJ", "ISFP", "ISTP"],
    ),
    (
        "q7",
        "线上虚拟城市英文导览作业",
        "作业要求你作为虚拟导游，用英文介绍一座你喜欢的国外城市，可以自由选择呈现形式。",
        [
            ("A", "即兴口头导览，边讲边自由发挥，喜欢临场表达"),
            ("B", "提前写好脚本，反复打磨之后再录制讲解视频"),
            ("C", "尽量缩减口头讲解篇幅，更多依靠图片文字来展示内容"),
            ("D", "选择纯图文报告，直接省去口语讲解部分"),
        ],
        ["ENFP", "INTJ", "ISFP", "ISTJ"],
    ),
    (
        "q8",
        "英文即兴抽奖问答",
        "晚会抽奖，中奖之后主持人要求你用英文说一段获奖感言才能领取奖品，你事先完全不知情。",
        [
            ("A", "从容即兴发言，大方表达感受"),
            ("B", "短暂思考几秒，组织简单句子完成感言"),
            ("C", "大脑瞬间空白，只能挤出寥寥几个单词"),
            ("D", "希望可以跳过英文发言环节"),
        ],
        ["ESFP", "ISTJ", "ISFP", "INTJ"],
    ),
    (
        "q9",
        "校园咖啡角偶遇问推荐",
        "课间在图书馆咖啡角排队，前面一位交换生转身用英语问你哪款饮品最好喝，你会怎么反应？",
        [
            ("A", "笑着推荐自己最爱的口味，还顺带和他多聊两句课程或校园日常"),
            ("B", "用简短清晰的英文指出招牌款和甜度，礼貌微笑后结束对话"),
            ("C", "心里一紧，指着菜单图片蹦出几个单词，生怕对方继续追问"),
            ("D", "假装低头看手机或轻轻摆手，希望店员来帮他解答"),
        ],
        ["ESFP", "ISTJ", "ISFP", "ISTP"],
    ),
    (
        "q10",
        "外教课随机开放讨论",
        "全英文通识课上，外教抛出一道有趣的话题并环视教室寻找自愿发言的同学，你会？",
        [
            ("A", "立刻举手抢答，想到什么观点直接用英文展开，享受课堂互动"),
            ("B", "先在纸上写下两三个关键词理顺思路，被点到也能稳稳说出来"),
            ("C", "默默低头避免眼神接触，在心里祈祷老师千万别点到自己"),
            ("D", "更愿意课后在学习平台发英文文字帖补充，完全不想当众开口"),
        ],
        ["ENFP", "ISTJ", "INFP", "INTJ"],
    ),
    (
        "q11",
        "英文电影配音摊位体验",
        "社团招新现场摆着经典英文电影配音摊位，戴上耳机配完 30 秒就能领限定周边，你会？",
        [
            ("A", "马上排队挑战情绪最饱满的主角片段，还顺手模仿原片腔调"),
            ("B", "挑一段语速适中、台词清晰的旁白，先默读一遍再稳妥配完"),
            ("C", "站在旁边看别人配觉得挺好玩，但一想到路人围观就不敢上前"),
            ("D", "觉得当众配音太社死，拿张宣传单就迅速溜走"),
        ],
        ["ENFP", "ISTJ", "INFP", "INTJ"],
    ),
    (
        "q12",
        "给外国访客校园指路",
        "周末在教学楼附近散步，一位拿着校园地图的外国教授用英文向你问路去大礼堂，你会？",
        [
            ("A", "热情用英文边比划边讲解路线，顺路还带他走过容易绕晕的路口"),
            ("B", "用简单准确的方位表达（直走、左转、过操场）帮他指明方向"),
            ("C", "一紧张突然卡壳，赶紧掏出手机打开翻译软件打字给他看"),
            ("D", "礼貌微笑摇摇头，指着旁边的路标示意他再问问别人"),
        ],
        ["ESFP", "ISTJ", "ISFP", "ISTP"],
    ),
    (
        "q13",
        "小组英文汇报分工时刻",
        "英语课四人小组要做期末英文 Presentation，大家正在认领各自负责的板块，你会主动选？",
        [
            ("A", "主动揽下核心观点阐述和现场英文 Q&A 答疑，掌控节奏"),
            ("B", "认领结构清晰的案例/数据介绍部分，提前打磨讲稿稳妥上台"),
            ("C", "只挑台词最少、只需念几句过渡语的开场或致谢环节"),
            ("D", "主动包揽全组 PPT 制作与资料检索，只求不用上台说英文"),
        ],
        ["ENTP", "ENTJ", "ISFP", "INTJ"],
    ),
    (
        "q14",
        "21天英文口语打卡群",
        "朋友拉你加入“21天英文口语打卡群”，要求每天在群里发一条 1 分钟英文语音，你会？",
        [
            ("A", "立刻加入！每天挑新鲜话题自由发挥，还爱去听群友的语音互动"),
            ("B", "定好每天固定时间，先列小提纲再录一条干净利落的语音按时打卡"),
            ("C", "担心口音不好听被群友评判，反复重录好几遍还是不敢发出去"),
            ("D", "更想自己私下默默刷剧背词，不愿把英文语音发到公共群里"),
        ],
        ["ENFP", "ISTJ", "INFJ", "INTP"],
    ),
    (
        "q15",
        "国际文化节摊位打卡",
        "校园国际文化节上各国留学生摆摊互动，用英文聊满 3 个问题就能盖章换纪念品，你会？",
        [
            ("A", "超兴奋！挨个摊位主动聊天打卡，顺便交流不同国家的校园趣事"),
            ("B", "提前想好 3 个万能礼貌问题，按清单平稳完成交流拿印章"),
            ("C", "拉着英语好的朋友一起去，主要站在旁边微笑附和、偶尔补一句"),
            ("D", "远远拍几张热闹照片感受氛围就好，不打算亲自去英文对话"),
        ],
        ["ESFP", "ISTJ", "ISFJ", "ISTP"],
    ),
    (
        "q16",
        "深夜和 AI 语音自由练口语",
        "晚上回到寝室想练练英语表达，打开手机上的私密 AI 语音陪练（完全没人旁听），你的状态是？",
        [
            ("A", "像和老朋友唠嗑一样直接开聊，天马行空什么话题都敢用英文试"),
            ("B", "给 AI 定好明确场景（如面试/四六级话题），一问一答系统练并求纠错"),
            ("C", "虽然没人旁听轻松了不少，但还是习惯先打字组织一下再偶尔发语音"),
            ("D", "觉得对着手机说英文还是有点别扭，更喜欢只看 AI 的文字讲解"),
        ],
        ["ENFP", "INTJ", "INFP", "INTP"],
    ),
]


def _build_questions() -> list[dict]:
    questions: list[dict] = []
    for index, (qid, scenario, prompt_zh, options, mbti_patterns) in enumerate(
        _RAW_QUESTIONS, start=1
    ):
        built_options = []
        for opt_index, (key, text_zh) in enumerate(options):
            pattern = mbti_patterns[opt_index]
            built_options.append(
                {
                    "key": key,
                    "text_zh": text_zh,
                    "text_en": "",
                    "subs": dict(_DEFAULT_SUBS[key]),
                    "mbti": {letter: 2 for letter in pattern},
                }
            )
        questions.append(
            {
                "id": qid,
                "order": index,
                "scenario": scenario,
                "prompt_zh": prompt_zh,
                "prompt_en": "",
                "options": built_options,
            }
        )
    return questions


QUESTIONS: list[dict] = _build_questions()
QUESTION_MAP: dict[str, dict] = {question["id"]: question for question in QUESTIONS}

LANGUAGE_META: dict[str, dict[str, str]] = {
    "en": {"code": "en", "name": "英语", "written": "英文", "exam": "四六级"},
    "ja": {"code": "ja", "name": "日语", "written": "日文", "exam": "JLPT日语考级"},
    "es": {"code": "es", "name": "西班牙语", "written": "西语", "exam": "DELE西语考级"},
    "pt": {"code": "pt", "name": "葡萄牙语", "written": "葡语", "exam": "CAPLE葡语考级"},
}


def normalize_language(lang: str | None) -> str:
    raw = (lang or "en").strip().lower()
    return raw if raw in LANGUAGE_META else "en"


def localize_text(text: str, lang: str) -> str:
    code = normalize_language(lang)
    if code == "en" or not text:
        return text
    meta = LANGUAGE_META[code]
    return (
        text.replace("四六级", meta["exam"])
        .replace("全英文", f"全{meta['written']}")
        .replace("英文", meta["written"])
        .replace("英语", meta["name"])
    )


def public_questions(count: int = DEFAULT_COUNT, lang: str = "en") -> list[dict]:
    """从 16 题池随机不重复抽取 count 道，按目标外语替换关键词并重新编号 order=1..count。"""
    safe_count = max(1, min(int(count), TOTAL_POOL))
    code = normalize_language(lang)
    chosen = random.sample(QUESTIONS, safe_count)
    return [
        {
            "id": question["id"],
            "order": order,
            "scenario": localize_text(question["scenario"], code),
            "prompt_zh": localize_text(question["prompt_zh"], code),
            "prompt_en": "",
            "options": [
                {
                    "key": option["key"],
                    "text_zh": localize_text(option["text_zh"], code),
                    "text_en": "",
                }
                for option in question["options"]
            ],
        }
        for order, question in enumerate(chosen, start=1)
    ]
