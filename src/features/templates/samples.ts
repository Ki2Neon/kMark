/** Read-only, bundled Markdown. IDs stay stable when the UI language changes.
 * Sources are bibliographic references only. Selecting a sample makes no request.
 */
export type SampleTemplate = Readonly<{
  id: string;
  category: string;
  name: string;
  content: string;
  source: string | null;
  size: string;
  orientation: "portrait" | "landscape" | "square";
  pageCount: number;
  kind: keyof typeof kinds;
  purpose: string;
  direction: string;
}>;

const languages = ["ja", "en", "zh", "ko", "vi"] as const;
const markdown = import.meta.glob<string>("./samples/*/*.md", {
  eager: true, query: "?raw", import: "default",
});

const kinds = {
  report: ["報告書", "Report", "报告", "보고서", "Báo cáo"],
  booklet: ["冊子", "Booklet", "手册", "책자", "Tập sách"],
  slides: ["スライド", "Slides", "幻灯片", "슬라이드", "Trang chiếu"],
  form: ["帳票", "Form", "表单", "서식", "Biểu mẫu"],
  leaflet: ["リーフレット", "Leaflet", "宣传单", "리플릿", "Tờ gấp"],
  diagram: ["図解", "Diagram", "图解", "도표", "Sơ đồ"],
  guide: ["案内・手順", "Guide", "指南", "안내", "Hướng dẫn"],
  card: ["カード", "Card", "卡片", "카드", "Thẻ"],
  poster: ["ポスター", "Poster", "海报", "포스터", "Áp phích"],
  certificate: ["証書", "Certificate", "证书", "증서", "Chứng nhận"],
};
const directions = {
  portrait: ["縦", "Portrait", "纵向", "세로", "Dọc"],
  landscape: ["横", "Landscape", "横向", "가로", "Ngang"],
  square: ["正方形", "Square", "正方形", "정사각형", "Vuông"],
};

// Label order follows languages. Keep each body independent and editable as plain Markdown.
const catalogue = [
  {
    categories: ["総務","Administration","行政","총무","Hành chính"],
    entries: [
      { id: "minutes", source: "https://pm2.europa.eu/pm2-resources_en",
        kind: "report", size: "A4", orientation: "portrait", pageCount: 1,
        names: ["議事録","Meeting minutes","会议纪要","회의록","Biên bản họp"] },
      { id: "newsletter", kind: "booklet", size: "A5", orientation: "portrait", pageCount: 4,
        names: ["社内報","Staff newsletter","企业内刊","사보","Bản tin nội bộ"] },
      { id: "orientation", kind: "slides", size: "16:9", orientation: "landscape", pageCount: 4,
        names: ["新入社員説明会","New employee orientation","新员工入职说明会","신입 사원 설명회","Đón nhân viên mới"] },
    ],
  },
  {
    categories: ["経理","Accounting","财务","회계","Kế toán"],
    entries: [
      { id: "invoice", source: "https://docs.peppol.eu/poacc/billing/3.0/",
        kind: "form", size: "A4", orientation: "portrait", pageCount: 1,
        names: ["請求書","Invoice","付款通知单","청구서","Hóa đơn"] },
      { id: "expenses", kind: "form", size: "B5", orientation: "portrait", pageCount: 1,
        names: ["経費精算書","Expense claim","费用报销单","경비 정산서","Đề nghị thanh toán"] },
      { id: "cash-flow", kind: "form", size: "A3", orientation: "landscape", pageCount: 1,
        names: ["資金繰り表","Cash flow forecast","资金收支计划表","자금 수지표","Dự báo dòng tiền"] },
    ],
  },
  {
    categories: ["営業","Sales","销售","영업","Kinh doanh"],
    entries: [
      { id: "quote", source: "https://service.unece.org/trade/untdid/d02a/trmd/quotes_c.htm",
        kind: "form", size: "A4", orientation: "portrait", pageCount: 1,
        names: ["見積書","Quotation","报价单","견적서","Báo giá"] },
      { id: "proposal", kind: "slides", size: "16:9", orientation: "landscape", pageCount: 5,
        names: ["商品提案スライド","Product pitch","产品提案演示","상품 제안 발표","Giới thiệu sản phẩm"] },
      { id: "leaflet", kind: "leaflet", size: "A4", orientation: "landscape", pageCount: 2,
        names: ["三つ折りリーフレット","Tri-fold leaflet","三折页宣传单","3단 접지 리플릿","Tờ gấp ba"] },
    ],
  },
  {
    categories: ["IT","IT","信息技术","IT","Công nghệ thông tin"],
    entries: [
      { id: "requirements", kind: "report", size: "A4", orientation: "portrait", pageCount: 3,
        names: ["要件定義書","Requirements specification","需求规格说明书","요구사항 정의서","Đặc tả yêu cầu"] },
      { id: "architecture", kind: "diagram", size: "A3", orientation: "landscape", pageCount: 1,
        names: ["システム構成図","System architecture","系统架构图","시스템 구성도","Kiến trúc hệ thống"] },
      { id: "outage", source: "https://sre.google/workbook/postmortem-culture/",
        kind: "slides", size: "16:9", orientation: "landscape", pageCount: 4,
        names: ["障害振り返り","Incident review","故障复盘","장애 회고","Đánh giá sự cố"] },
    ],
  },
  {
    categories: ["製造","Manufacturing","制造","제조","Sản xuất"],
    entries: [
      { id: "standard-work", kind: "guide", size: "A3", orientation: "landscape", pageCount: 1,
        names: ["図解作業標準書","Visual work instructions","图解作业指导书","도해 작업 표준서","Hướng dẫn công việc minh họa"] },
      { id: "inspection", kind: "form", size: "B5", orientation: "portrait", pageCount: 1,
        names: ["検査成績書","Inspection report","检验报告","검사 성적서","Báo cáo kiểm tra"] },
      { id: "quality-review", kind: "slides", size: "4:3", orientation: "landscape", pageCount: 5,
        names: ["品質改善発表","Quality improvement review","质量改进汇报","품질 개선 발표","Cải tiến chất lượng"] },
    ],
  },
  {
    categories: ["建設","Construction","建筑","건설","Xây dựng"],
    entries: [
      { id: "schedule", kind: "form", size: "A3", orientation: "landscape", pageCount: 1,
        names: ["工程表","Construction schedule","施工进度表","공정표","Tiến độ thi công"] },
      { id: "construction-notice", kind: "guide", size: "B5", orientation: "portrait", pageCount: 1,
        names: ["近隣工事案内","Construction notice","周边施工通知","공사 안내문","Thông báo thi công"] },
      { id: "site-briefing", source: "https://dot.ca.gov/programs/construction/construction-manual/section-5-0-conduct-of-the-work",
        kind: "slides", size: "16:9", orientation: "landscape", pageCount: 4,
        names: ["工程会議資料","Site progress briefing","施工进度会议","공정 회의 자료","Họp công trường"] },
    ],
  },
  {
    categories: ["物流","Logistics","物流","물류","Kho vận"],
    entries: [
      { id: "shipping-label", kind: "card", size: "100×150 mm", orientation: "portrait", pageCount: 1,
        names: ["荷札","Shipping label","货签","배송 라벨","Nhãn giao hàng"] },
      { id: "delivery", kind: "form", size: "A5", orientation: "landscape", pageCount: 1,
        names: ["納品書","Delivery note","送货单","납품서","Phiếu giao hàng"] },
      { id: "warehouse-flow", source: "https://www.gs1.org/sites/default/files/docs/eancom/s4/recadv.pdf",
        kind: "diagram", size: "B4", orientation: "landscape", pageCount: 1,
        names: ["入出荷フロー","Receiving and dispatch flow","出入库流程图","입출고 흐름도","Quy trình nhập và xuất kho"] },
    ],
  },
  {
    categories: ["小売","Retail","零售","소매","Bán lẻ"],
    entries: [
      { id: "invitation", kind: "card", size: "100×148 mm", orientation: "portrait", pageCount: 1,
        names: ["招待はがき","Invitation postcard","邀请明信片","초대 엽서","Bưu thiếp mời"] },
      { id: "retail-pop", kind: "poster", size: "1:1", orientation: "square", pageCount: 1,
        names: ["店頭POP","In-store display","店内促销海报","매장 홍보물","Bảng quảng cáo tại cửa hàng"] },
      { id: "sales-analysis", kind: "slides", size: "16:9", orientation: "landscape", pageCount: 4,
        names: ["売上分析","Sales analysis","销售分析","매출 분석","Phân tích doanh số"] },
    ],
  },
  {
    categories: ["飲食","Food service","餐饮","외식","Ẩm thực"],
    entries: [
      { id: "menu", kind: "booklet", size: "A5", orientation: "portrait", pageCount: 2,
        names: ["メニュー","Menu","菜单","메뉴판","Thực đơn"] },
      { id: "shop-card", kind: "card", size: "91×55 mm", orientation: "landscape", pageCount: 1,
        names: ["ショップカード","Shop card","店铺名片","숍 카드","Danh thiếp cửa hàng"] },
      { id: "seasonal-poster", kind: "poster", size: "B4", orientation: "portrait", pageCount: 1,
        names: ["季節商品ポスター","Seasonal poster","季节新品海报","계절 상품 포스터","Áp phích theo mùa"] },
    ],
  },
  {
    categories: ["教育","Education","教育","교육","Giáo dục"],
    entries: [
      { id: "worksheet", kind: "guide", size: "B5", orientation: "portrait", pageCount: 1,
        names: ["学習プリント","Worksheet","学习单","학습지","Phiếu bài tập"] },
      { id: "lesson-slides", kind: "slides", size: "4:3", orientation: "landscape", pageCount: 5,
        names: ["授業スライド","Lesson slides","教学课件","수업 슬라이드","Bài giảng"] },
      { id: "certificate", kind: "certificate", size: "A4", orientation: "landscape", pageCount: 1,
        names: ["修了証書","Certificate of completion","结业证书","수료증","Giấy chứng nhận hoàn thành"] },
    ],
  },
  {
    categories: ["医療・介護","Health & social care","医疗与照护","의료·돌봄","Y tế và xã hội"],
    entries: [
      { id: "handover", kind: "form", size: "A4", orientation: "landscape", pageCount: 1,
        names: ["申し送り記録","Shift handover","交接班记录","인계 기록","Bàn giao ca"] },
      { id: "visiting", kind: "guide", size: "A5", orientation: "portrait", pageCount: 1,
        names: ["面会案内","Visitor guide","探访指南","면회 안내","Hướng dẫn thăm gia đình"] },
      { id: "postcard", kind: "card", size: "148×100 mm", orientation: "landscape", pageCount: 1,
        names: ["近況報告カード","Family update card","近况分享卡","안부 카드","Bưu thiếp gia đình"] },
    ],
  },
  {
    categories: ["研究","Research","研究","연구","Nghiên cứu"],
    entries: [
      { id: "research", kind: "report", size: "A4", orientation: "portrait", pageCount: 1,
        names: ["研究抄録","Research abstract","研究摘要","연구 초록","Tóm tắt nghiên cứu"] },
      { id: "research-poster", kind: "poster", size: "A1", orientation: "portrait", pageCount: 1,
        names: ["学会ポスター","Conference poster","学术海报","학술 포스터","Áp phích hội nghị"] },
      { id: "research-talk", kind: "slides", size: "16:9", orientation: "landscape", pageCount: 5,
        names: ["研究発表","Research presentation","研究成果汇报","연구 발표","Báo cáo nghiên cứu"] },
    ],
  },
] as const;

export function getSampleTemplates(language: string): readonly SampleTemplate[] {
  const index = Math.max(0, languages.findIndex(code => code === language));
  return catalogue.flatMap(group => group.entries.map(entry => {
    const content = markdown[`./samples/${languages[index]}/${entry.id}.md`];
    if (!content) throw new Error(`Missing bundled sample ${entry.id} (${languages[index]})`);
    return {
      id: entry.id,
      category: group.categories[index],
      name: entry.names[index],
      content,
      source: "source" in entry ? entry.source : null,
      size: entry.size,
      orientation: entry.orientation,
      pageCount: entry.pageCount,
      kind: entry.kind,
      purpose: kinds[entry.kind][index],
      direction: directions[entry.orientation][index],
    };
  }));
}

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/(\d)[x×](?=\d)/gu, "$1×");
}

/** Search the catalogue labels as well as the example text. Match common
 * paper codes against metadata to avoid false hits inside hex colours. */
export function matchesSample(sample: SampleTemplate, query: string) {
  const terms = normalize(query).trim().split(/\s+/u);
  const size = normalize(sample.size);
  const labels = normalize([sample.name, sample.category, sample.purpose, sample.direction,
    sample.size, sample.size + sample.direction, sample.size.replace(" ", "")].join(" "));
  return terms.every(term => {
    if (/^(?:[ab]\d|16:9|4:3|1:1)$/u.test(term)) return size === term;
    return labels.includes(term) || normalize(sample.content).includes(term);
  });
}
