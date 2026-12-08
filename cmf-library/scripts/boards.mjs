// A style ID stays with its definition even when new articles change the timeline.
const styleGuide = [
  {
    id: 'S01', name: '线向·节律', english: 'Linear Rhythm', color: '#885260',
    definition: '让重复线迹的走向或间距成为表面的主要图形。',
    features: ['平行或交叉的细线成组重复', '换向或改变间距后，纹面的节奏随之改变'],
  },
  {
    id: 'S02', name: '肌理·露层', english: 'Exposed Structure', color: '#657254',
    definition: '在样片边缘打开表面，露出颗粒、纱线或支撑层。',
    features: ['表层与剖面或反面同时入画', '边缘显出大面上不易辨认的构造'],
  },
  {
    id: 'S03', name: '色域·分层', english: 'Layered Fields', color: '#9b6749',
    definition: '以相邻的成片色域组织明度和冷暖，交界处保留材质差异。',
    features: ['连续色面之间有清楚的交界', '相邻部位的明度或冷暖形成层次'],
  },
];

// Show a shared term only while observations from at least two styles support it.
const sharedTerms = {
  明暗交界: '相邻亮面与暗面让表面起伏或投影轮廓可见。',
  纹向: '连续的细线显出材料主方向，可沿边缘追踪其走向。',
  边缘露层: '上层终止的边界露出下方材料，可以沿边辨认叠放次序。',
};

function readDate(value) {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value || '');
  if (match) {
    const [, year, month, day] = match;
    const maxDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
    if ((!month || (+month >= 1 && +month <= 12)) && (!day || (+day >= 1 && +day <= maxDay))) {
      return {
        date: value, dateLabel: value.replaceAll('-', '.'),
        precision: day ? 'day' : month ? 'month' : 'year',
      };
    }
  }
  return { date: '', dateLabel: '日期待考', precision: 'unknown' };
}

function makeRecord({ book, study, boardImage }) {
  const evidence = (Array.isArray(study?.observations) ? study.observations : [])
    .filter((obs) => typeof obs?.keyword === 'string' && obs.keyword.trim() && typeof obs?.detail === 'string' && obs.detail.trim())
    .map((obs) => ({ keyword: obs.keyword.trim(), detail: obs.detail.trim() }));
  const style = styleGuide.find((candidate) => candidate.id === study?.style);
  const image = boardImage?.src || '';
  const styleId = style && image && evidence.length ? style.id : '';
  let reason = String(study?.reason || style?.definition || '文章尚未标注已定义的风格。');
  if (!image) reason = '文章暂缺可对照的正文配图。';
  else if (study?.style && !style) reason = '所标注的风格编号尚未定义。';
  else if (style && !evidence.length) reason = '文章尚未记录支持归类的可见特征。';
  return {
    id: book.id, title: book.title, url: book.url, category: book.category,
    ...readDate(book.date), styleId, image, alt: boardImage?.alt || '', reason,
    imageType: image ? String(study?.imageType || '正文配图') : '',
    source: image ? String(study?.source || ('《' + book.title + '》正文配图')) : '',
    features: evidence.map((obs) => obs.detail),
    keywords: evidence.map((obs) => obs.keyword),
  };
}

function byDate(a, b) {
  // Unknown dates have no position in the dated sequence. Ties use a stable article ID.
  return (a.date || '\uffff').localeCompare(b.date || '\uffff') || a.id.localeCompare(b.id, 'zh-CN');
}

export function buildBoards(articles) {
  const records = articles.map(makeRecord).sort(byDate);
  const styles = [];
  for (const guide of styleGuide) {
    const members = records.filter((record) => record.styleId === guide.id);
    if (!members.length) continue;
    const keywords = [...new Set(members.flatMap((record) => record.keywords))];
    styles.push({
      ...guide,
      keywords,
      recordIds: members.map((record) => record.id),
      firstDate: members[0].date,
    });
  }
  styles.sort((a, b) => byDate({ id: a.id, date: a.firstDate }, { id: b.id, date: b.firstDate }));

  const commonKeywords = [];
  for (const [keyword, feature] of Object.entries(sharedTerms)) {
    const matches = records.filter((record) => record.styleId && record.keywords.includes(keyword));
    if (new Set(matches.map((record) => record.styleId)).size < 2) continue;
    commonKeywords.push({ keyword, feature, recordIds: matches.map((record) => record.id) });
  }
  return {
    dateBasis: '按文章发布日期排序，节点间距不代表时长。日期保留原文精度。',
    styles, records, commonKeywords,
  };
}
