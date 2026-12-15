import type { Feed, Item, Health } from "../types/feed";
import { day } from "../utils/format";
const marks = [
  '<rect width="200" height="200" fill="#143e40"/><circle cx="125" cy="68" r="42" fill="#ffbc48"/><path d="M-5 140 Q62 44 215 130 V210 H-5" fill="#4fa678"/><path d="M-5 115 Q92 154 205 88 V210 H-5" fill="#a8cf7a"/><path d="M-5 210 Q55 126 212 153 V210Z" fill="#fcdb8b"/><path d="M-5 190 Q75 147 212 180 V210H-5Z" fill="#2d7a61"/>',
  '<rect width="200" height="200" fill="#ffca81"/><circle cx="60" cy="65" r="40" fill="#fff2ca"/><path d="M0 120L90 78V200H0" fill="#ec6734"/><path d="M90 78L130 110V200H90" fill="#a44029"/><path d="M125 90L200 45V200H125" fill="#285675"/><path d="M0 164L100 145L200 185V200H0" fill="#f89c49"/><path d="M30 132V146M57 120V134M156 100V119M180 90V109" stroke="#fff0ca" stroke-width="11"/>',
  '<rect width="200" height="200" fill="#afcff2"/><path d="M0 142L142 0H200L0 200" fill="#4262aa"/><circle cx="105" cy="100" r="71" fill="#182852"/><circle cx="105" cy="100" r="43" fill="none" stroke="#4068a7" stroke-width="17"/><circle cx="105" cy="100" r="20" fill="#ff7636"/><circle cx="105" cy="100" r="6" fill="white"/>',
  '<rect width="200" height="200" fill="#f5c8c1"/><path d="M43 0H95V200H43ZM138 0H188V200H138Z" fill="#cc5449"/><circle cx="100" cy="100" r="75" fill="#ffedc3"/><path d="M67 141V83L134 49V141" fill="#4a292c"/>',
].map(
  (s) =>
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        s +
        "</svg>",
    ),
);
const posts = [
  [
    "山野来信",
    "为什么一片城市绿地，能让人放松下来？",
    "散步时，树影和鸟鸣能让紧绷的注意力短暂休息。",
    "城市漫步",
    "生活方式",
    "离家近、容易走进去的绿地，更容易成为日常习惯。",
    "沿途有树荫、长椅和连续步道，比单纯增加绿地面积更有用。",
    "试着把午后刷屏的十分钟换成一段不设目标的散步。",
  ],
  [
    "街角研究所",
    "一家独立咖啡馆，如何留住街坊？",
    "熟客愿意再来，往往是因为店里有一个属于自己的位置。",
    "城市观察",
    "商业",
    "早上靠窗的座位留给附近上班的人，午后再重新布置长桌。",
    "菜单保留稳定的基础款，小批量试做的饮品由熟客投票。",
    "判断一家店和社区的关系，可以先看一周里反复出现的面孔。",
  ],
  [
    "声音切片",
    "听一张唱片，为什么要从第一首开始？",
    "曲序把独立的歌连成一段有起伏的故事。",
    "音乐",
    "创作",
    "开场曲用音色为整张唱片定调。",
    "相邻两首歌之间的停顿，也能引导听众的情绪。",
    "重新听一次自己喜欢的专辑，留意那些没有声音的地方。",
  ],
  [
    "住进日常",
    "小房间里的光线，应该怎么安排？",
    "在常用的位置布置局部照明，可以让同一间屋子适合多种活动。",
    "设计",
    "生活方式",
    "从每天实际坐下的位置判断光线的方向。",
    "用墙面反射柔化过亮的点光源。",
    "睡前阅读与专注工作需要不同的灯光。",
  ],
];
export function demoData(): { feed: Feed; status: Health } {
  const time = new Date().toISOString();
  const items: Item[] = posts.map(
    ([creatorName, title, tldr, a, b, ...keyTakeaways], n) => {
      const platform = n % 2 === 0 ? "xiaoyuzhou" : "bilibili";
      const publishedAt =
        n < 2
          ? new Date(
              Date.now() -
                Math.min(n * 3600000, (Date.now() + 28800000) % 86400000),
            ).toISOString()
          : new Date(Date.now() - 86400000 * (n - 1)).toISOString();
      return {
        id: "demo:" + n,
        platform,
        creatorId: "sample:" + n,
        creatorName,
        sourceId: "sample" + n,
        title,
        creatorAvatar: marks[n],
        cover: marks[n],
        url:
          platform === "xiaoyuzhou"
            ? "https://www.xiaoyuzhoufm.com/"
            : "https://www.bilibili.com/",
        publishedAt,
        fetchedAt: time,
        durationSeconds: [1566, 836, 1297, 1530][n],
        generatedBy: "model",
        sourceQuality: n % 2 ? "official_subtitle" : "asr_transcript",
        sourceQualityLabel: n % 2 ? "官方字幕总结" : "全文转录总结",
        rawShownotes: title + "\n" + tldr,
        transcriptExcerpt: "",
        summary: {
          tldr,
          keyTakeaways,
          chapters: keyTakeaways.map((summary, i) => ({
            timestamp: ["01:25", "04:10", "09:15"][i],
            seconds: [85, 250, 555][i],
            title: ["从一个问题开始", "细节与观察", "值得一试的做法"][i],
            summary,
          })),
          quotes: [tldr],
          insight: keyTakeaways[2],
          tags: [a, b],
        },
      };
    },
  );
  return {
    feed: {
      schemaVersion: 1,
      generatedAt: time,
      creators: items.map((i) => ({
        id: i.creatorId,
        sourceId: i.creatorId,
        name: i.creatorName,
        platform: i.platform,
        url: i.url,
        enabled: true,
        avatar: i.cover,
        latestPublishedAt: i.publishedAt,
        itemCount: 1,
      })),
      items,
      archiveMonths: [],
      dailyBriefings: [
        {
          date: day(),
          headline: "城市里，什么样的地方让人愿意停留？",
          overview:
            "今天从一片绿地走到一家街角咖啡馆，看看树荫、长椅与熟悉的座位如何改变我们的日常。",
          itemCount: 2,
          generatedAt: time,
          generatedBy: "model",
          highlights: items
            .slice(0, 2)
            .map((i) => ({
              topic: i.summary.tags[0],
              summary: i.summary.tldr,
              relatedItemIds: [i.id],
            })),
        },
      ],
    },
    status: {
      generatedAt: time,
      events: [],
      failed: 0,
      notesOnly: 0,
      extractOnly: 0,
      updates: 2,
    },
  };
}
