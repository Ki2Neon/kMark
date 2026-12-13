# kMark の利用規約とプライバシーに関する国・地域別の確認

2026-12-13 調査 ｜ [利用規約・免責事項](../TERMS_OF_USE.md) ｜ [プライバシーポリシー](../PRIVACY.md) ｜ [配布物の確認](distribution-review.md)

## 今回の結論

README の10言語に合わせて規約とプライバシー説明を公開できるようにした。利用者の言語から準拠法を決めない。訳文への同意を MIT ライセンスの利用条件にせず、一律の免責、補償の転嫁、外国裁判所の専属指定、起動による個人情報処理への包括同意も設けていない。

### 改訂 r2 の判断と限界

- [MIT 原文](../LICENSE)と同梱の許諾文は維持する。第2節は無償提供時に追加で約束しない保証・保守・復旧の範囲を示す。別の契約や法令上の義務は残る。
- 第3節では、消費者に対する追加の賠償制限を設けない。故意・重過失、生命・身体・健康等の例外を先に示す。事業者間の軽過失についても一律の金額上限を置かず、通常生じ、合意時に合理的に予見できた損害を基準にする。[消費者庁の第8～10条解説](https://www.caa.go.jp/policies/policy/consumer_system/consumer_contract_act/annotations/assets/consumer_system_cms203_230915_12.pdf)と[フランス消費法典 R212-1 第6号](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032807196/)を参照。
- アプリは規約への同意を取得・記録しない。掲載や同梱だけで追加の責任制限が契約内容になるとは扱わない。事業者向けの契約でこの制限に依拠する場合は、適用法、相手への事前表示、合意の成立を別途確認する。日本の定型約款については[法務省の解説](https://www.moj.go.jp/content/001255638.pdf#page=3)を参照。プライバシー説明も、必要な同意や権利行使窓口の代わりにはならない。

無料の個人開発で、開発者が編集文書を自動収集せず、広告・開発者向け解析を組み込まない現状を前提とする。翻訳や無料公開だけで現地法の適用・不適用は確定しない。以下は代表的な16の国・地域と EU 共通ルールの確認記録。全世界の州・地域法、制裁・輸出管理、事業者の個別事情や翻訳の法的同等性は網羅していない。現地法律家による審査は未実施。

## データの流れと残る確認事項

| 場面 | 確認した実装 | 配布・運営で確認すること |
| --- | --- | --- |
| デスクトップ | 下書き、パス、プレビュー、設定を端末に保持。メモは別の実ファイル | [保存箇所と初期化](usage.md#規約と保存データを確認する)を案内。更新・削除時にデータが残る場合を考慮 |
| Web 版 | ブラウザーのファイル領域やローカルストレージに下書きや設定を保存。[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) はセキュリティ目的で訪問者の IP アドレスを記録 | 開発者とホストの役割、保存・読取の目的ごとの必要性を検討。事前同意を必要とする用途には、同意前の停止と拒否手段を別途実装する |
| 外部素材・書き出し | Web 版では相対パスも配信元への通信になり得る。外部素材は表示時や書き出しの最終確認前にも取得され得る | 接続先と送信内容を説明。書き出しに含まれる文書フォルダー外のファイルや一時コピーにも注意 |
| 外部 API | 初期無効。トークンで公開フォルダー内の UTF-8 テキストと公開セッションの未保存本文等を取得可能。別名保存後も既存セッションの公開が続く場合がある | 変更提案の承認と読み取りの権限を区別。停止時は API を無効化して全インスタンスを終了。連携先での保存・国外移転も確認 |
| Windows | インストーラーは WebView2 Runtime を同梱・自動取得しない。別途導入した Runtime には診断、更新、SmartScreen の機能がある | [Microsoft のデータ取扱い](https://learn.microsoft.com/ja-jp/microsoft-edge/webview2/concepts/data-privacy)と [SDK ローダーの許諾](../public/licenses/rust.txt)を区別。無通信を保証する表現を避ける |
| 問い合わせ | [GitHub Issues](https://github.com/Ki2Neon/kMark/issues) は任意の一般質問用。開発者も投稿内容・公開プロフィールを閲覧できる | 個人情報、文書、ログ、秘密情報を求めない。非公開の申出先、運営者の法的な身元・所在地、受領後の利用目的、消去期間、国外移転などは個別に確認 |

**窓口について**　現時点では一般公開用の開発者名 Ki2Neon と公開の質問先のみ。本人確認資料を公開投稿させない。X の DM は[受信設定](https://help.x.com/ja/using-x/direct-messages)やアカウントの有無に依存する。任意の相談先にはなり得るが、法律が求めるメールアドレスや住所等の代替になるとは限らない。対象市場で必要なら、個人情報の公開を必要としない専用メールやフォームを設け、管理者情報と権利請求手順を掲載する。問い合わせ経路の追加自体が新たな個人データ処理になる。

**再確認の契機**　広告・解析、販売や有料サポート、アカウント、クラウド同期、問い合わせフォーム、国を指定した販促を始める前に、対象地域とデータ処理を再評価する。画面・操作説明書は4言語。10言語で読める範囲は README と規約・プライバシー説明であり、インストーラーや第三者ライセンス全文まで翻訳済みとは案内しない。

## 国・地域別の確認

### 日本（ja）

- 事業者・消費者間の契約に当たる場合、損害賠償責任の全面免除や故意・重過失の一部免除、不当に一方的な条項は無効となり得る。[消費者契約法第8～10条の逐条解説](https://www.caa.go.jp/policies/policy/consumer_system/consumer_contract_act/annotations/)
- 問い合わせの管理などで個人情報取扱事業者に該当する場合、利用目的の通知・公表、保有個人データに関する氏名・住所等の表示、開示等の手続、安全管理を確認する。[個人情報保護委員会の通則ガイドライン](https://www.ppc.go.jp/personalinfo/legal/guidelines_tsusoku/)

### 中国本土（zh-CN）

- 中国本土で対象の情報技術製品を公開・販売・宣伝する場合、簡体字の訳文や製品表示が現地の言語規範に合うか確認する。[教育部令54号第2・3条](https://www.moe.gov.cn/srcsite/A02/s5911/moe_621/202301/t20230113_1039278.html)
- 定型約款で契約する場合、重要な免責条項を目立たせ、人身損害や故意・重大な過失による財産損害の責任を除外しない。[民法典第496・497・506条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)
- 中国国内の人へのサービス提供を目的に国外で個人情報を扱う場合、連絡先等の事前告知と中国国内の機関設置・代理人指定等を確認する。中国から国外に提供する場合は移転の根拠と個別同意の要否も確認する。[個人情報保護法第3・17・38・39・53条](https://www.cac.gov.cn/2021-08/20/c_1631050028355286.htm)

### 台湾（zh-TW）

- 事業者と消費者の定型契約に該当する場合、契約前に条項を明示し、合理的な閲覧期間を設ける。著しく不公平な条項や安全上の責任の事前免除は避ける。[消費者保護法第10条の1・第11～13条](https://law.moj.gov.tw/LawClass/LawAll.aspx?PCode=J0170001)
- 同法第24条の輸入商品・サービスに該当する場合、原産地と同等の中国語表示・説明書が必要。繁体字の規約に加え、操作説明と警告の範囲も確認する。
- 台湾国民の個人情報を域外で扱う場合も適用され得る。開発者が収集する場合、目的・項目・利用期間・地域・提供先・権利行使方法などの告知、適法な根拠と国際移転の制限を確認する。[個人資料保護法第8・19・21・51条](https://law.moj.gov.tw/LawClass/LawAll.aspx?PCode=I0050021)（[改正前の条文](https://law.moj.gov.tw/LawClass/LawOldVer.aspx?pcode=I0050021)も参照）

### 香港（zh-TW・en）

- 事業上の責任に免責条項の規制が及ぶ場合、過失による死亡・身体傷害の責任は利用者の同意があっても免除できない。[香港政府の解説・管制免責條款條例第7条](https://www.info.gov.hk/gia/general/202406/19/P2024061900306.htm)
- 開発者が個人データを収集する場合、繁体字や英語など利用者が理解できる形で、収集時までに目的・提供の任意性・移転先の種類等を知らせる。開示・訂正請求を公開投稿せずに済む窓口も確認する。[個人資料私隱專員公署・保護原則1(3)](https://www.pcpd.org.hk/english/publications/files/guidance_internet_e.pdf#page=2)
- 国外に処理を委託する場合は保存期間と安全対策、当初の目的を超えて移転する場合は同意の要否を確認する。[同公署・保護原則2～4](https://www.pcpd.org.hk/english/resources_centre/publications/guidance/files/GN_crossborder_e.pdf#page=2)

### 韓国（ko）

- 韓国語対応は韓国内の利用者を対象にしているかを判断する一要素。提供方法、個人情報の取扱いと利用者への影響も考慮する。[個人情報保護委員会の域外適用ガイド](https://pipc.go.kr/np/cop/bbs/selectBoardArticle.do?bbsId=BS074&mCode=C020010000&nttId=10056)
- 事業者の約款に該当する場合、平易な韓国語で重要事項を目立たせ、契約前に説明する。故意・重大な過失の免責や不当な責任制限は避ける。[約款規制法第3・7条](https://www.law.go.kr/LSW/lsInfoP.do?ancYnChk=0&chrClsCd=010202&efYd=20240807&lsiSeq=260021&urlMode=lsInfoP)
- 開発者が個人情報処理者に該当する場合、目的・保存期間・廃棄方法・権利行使方法・相談先等を明示する。国外への委託や保管も、法的根拠と別途同意の要否を確認する。[個人情報保護法第30条](https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1006185717)・[第28条の8](https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1029332483)

### 欧州連合（EU共通）

- 翻訳や閲覧可能性だけで適用は決まらない。域外の個人開発でも、EU域内の人への無料提供や行動監視に関連して個人データを処理する場合は、[GDPR前文23・第3条](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng)を確認する。現地語での配布や宣伝も判断材料になる。
- 本文の自動送信がなくても、GitHub Pagesのログと開発者が扱うIssuesの投稿・プロフィールは別に評価する。管理者に該当すれば処理根拠、保存期間、連絡先、権利行使方法、域内代理人の要否を確認する（第6・12～14・27条）。公開Issuesしかない現状では、個人情報を公開せずに請求できる窓口が課題。
- 域外の別事業者にデータを渡す場合は、移転元・受領者・処理場所を特定し、[域外移転の該当性](https://www.edpb.europa.eu/system/files/documents/2023-02/edpb_guidelines_05-2021_interplay_between_the_application_of_art3-chapter_v_of_the_gdpr_v2_en_0.pdf#page=3)とGDPR第44～49条の移転根拠を確認する。[端末保存・読取](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02002L0058-20091219)は第5条3項の国内実施法に従い、通信や利用者が明示的に求めた機能に不可欠な場合等を除き原則事前同意。
- [デジタルコンテンツ指令第3条5項f](https://eur-lex.europa.eu/eli/dir/2019/770/oj/eng)の無償オープンソース除外には、利用者提供データの処理目的を当該ソフトの安全性・互換性・相互運用性の改善に限る等の条件がある。[消費者向けの不公正条項規制](https://eur-lex.europa.eu/legal-content/en/TXT/?uri=CELEX:31993L0013)や個人情報保護は別に確認する。

### ドイツ（de）

- ドイツ語化だけで日本の個人開発者に住所公開義務が生じるとは限らない。[メディア州間協定第1条7項・第18条](https://www.die-medienanstalten.de/fileadmin/user_upload/Rechtsgrundlagen/Gesetze_Staatsvertraege/Medienstaatsvertrag_MStV.pdf)の拠点等の要件を満たし、純粋な私的・家族目的を超えるサイトでは氏名・住所の表示を確認する。
- 通常有償で事業として提供するデジタルサービスには[DDG第5条](https://www.gesetze-im-internet.de/ddg/__5.html)の電子メール等の表示要件がある。消費者向け定型約款で生命・身体・健康の損害や重過失等を包括免責しない（[民法第309条7号](https://www.gesetze-im-internet.de/bgb/__309.html)）。
- [TDDDG第25条](https://www.gesetze-im-internet.de/ttdsg/__25.html)に照らし、言語設定と下書きの保存がそれぞれ要求された機能に不可欠か確認する。GitHub経由の個人データ処理・域外移転はEU共通項目を適用する。

### フランス（fr）

- フランス市場向けの提供では、[フランス語使用法第2条](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006421210)に従い、製品紹介・使用方法・保証条件が仏語で分かるか確認する。事業者の義務違反に対する消費者の賠償請求権を削減しない（[消費法典R212-1条6号](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032807196/)）。
- [デジタル経済信頼法第1-1条](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000049568614)が適用される場合、非職業的なサイト運営者の匿名特例にもホストへの本人識別情報の提供とホスト名・所在地の公開等が必要。GitHubの利用者名だけで足りるかは未確認。
- [CNILの端末保存指針](https://www.cnil.fr/fr/cookies-et-autres-traceurs/que-dit-la-loi)では、言語選択等はサービスに本来備わり利用者が期待する機能なら同意の例外になり得る。下書き保存は個別に、外部へのデータ提供はEU共通項目に沿って確認する。

### スペイン（es）

- 消費者向け契約が成立する場合は、[消費者保護法第60条4項・第86条・第98条1項](https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555)に従い、契約前情報を少なくともスペイン語で提示する。販売地域・当事者の求めに応じた他の公用語への対応と免責範囲も確認する。
- [情報社会サービス法第4・10・22条と付属書a](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758)では、無償でも提供者の経済活動に該当し得る。欧州経済領域外からスペインを特に対象として提供する場合、事業者名・住所・電子メール等の表示と端末保存への同意要否を確認する。
- スペイン語訳の存在とスペイン市場向けの勧誘を区別する。GitHub上の投稿対応や第三者へのデータ移転はEU共通項目に沿って確認する。

### 英国（en）

- 英訳のみで英国向け提供とは決まらない。英国での活動や、英国内の人への提供・行動監視に関連する処理には[英国GDPR第3条](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/personal-information-what-is-it/who-does-the-uk-gdpr-apply-to/)を確認する。GitHubとの役割分担、非公開の連絡手段、[国外移転の根拠](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/a-brief-guide-to-international-transfers/)をEUとは別に検討する。
- 事業者の消費者向け通知にも公平性・明瞭性が必要。過失による死亡・傷害の責任は排除できない（[消費者権利法第62・65・68条](https://www.legislation.gov.uk/ukpga/2015/15/part/2)）。対象事業者は[電子商取引規則第6条](https://www.legislation.gov.uk/uksi/2002/2013/regulation/6)の氏名・所在地・電子メール等の表示を確認する。
- [ICOの端末保存指針](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-exceptions/)では、言語設定の記憶に外観設定の例外を使うには、明確な目的説明と無料で簡単に拒否できる手段等が必要。下書きの自動保存まで同じ例外に含めない。

### 米国（en・es）

- 「一切保存しない」「一切送信しない」といった表示と実際の挙動が違えば、商取引で不公正・欺瞞的な表示が問題になり得る。[FTC の開発者向け案内](https://www.ftc.gov/business-guidance/resources/marketing-your-mobile-app-get-it-right-start)
- 例としてカリフォルニア州では、州内の消費者の個人識別情報をオンラインで収集する商用サイト等に CalOPPA の明瞭な方針掲示等が求められる。現時点で商用該当性は未確定。他州も個別に確認する。[州司法長官の説明](https://oag.ca.gov/sites/all/files/agweb/pdfs/cybersecurity/making_your_privacy_practices_public.pdf#page=21)

### カナダ（en・fr）

- 営利活動に伴う個人情報の取扱いには州法と、州境・国境を越える取扱いを含めた連邦法の適用範囲を確認する。[カナダ連邦プライバシー委員会](https://www.priv.gc.ca/en/privacy-topics/privacy-laws-in-canada/the-personal-information-protection-and-electronic-documents-act-pipeda/pipeda_brief/)
- ケベック州ではフランス語版ソフトウェアが存在する場合の提供条件と、定型契約に該当する場合の仏語版の事前提示等を確認する。仏語の README と規約だけで仏語版のソフトウェアを提供したことにはならない。[フランス語憲章第52.1・55条](https://www.legisquebec.gouv.qc.ca/fr/document/lc/C-11)・[州の解説](https://www.oqlf.gouv.qc.ca/francisation/entreprises/contrats-adhesion.html)

### オーストラリア（en）

- 取引・商業活動における対象の供給で、法定の消費者保証を契約で排除しない。[競争・消費者委員会の解説](https://www.accc.gov.au/business/selling-products-and-services/consumer-rights-and-guarantees)
- 個人情報に関する小規模事業者の例外は、事業規模とデータの取扱内容などで判断する。[豪州情報委員会の案内](https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/organisations/small-business)

### ブラジル（pt-BR）

- 消費者取引に当たる場合、製品情報はポルトガル語で明示し、法定の賠償責任を免除・軽減しない。[消費者保護法3・25・31・51条](https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm)
- 商業販売に移る場合は、バージョンごとの技術的有効期間の表示と、その期間中の技術支援を確認する。[ソフトウェア法7～9条](https://www.planalto.gov.br/ccivil_03/leis/l9609.htm)
- 国内での処理・収集や国内所在者への提供を目的とした処理などが対象。無料公開だけで純私的利用の例外は確定しない。開発者が個人データを扱う場合、処理根拠、連絡先、権利行使と国外移転の条件を確認する。[個人データ保護法3・4・7・9・18・33条](https://planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm)

### ロシア（ru）

- 消費者向けの販売・サービス契約に当たる場合、必要な情報をロシア語で示し、法定の権利を制限しない。[消費者保護法8・10.1条](https://zpp.rospotrebnadzor.ru/news/federal/571857)・[16条](https://zpp.rospotrebnadzor.ru/news/federal/576199)
- 国外の個人開発者でも、ロシア国民との契約や本人の同意などに基づく個人データ処理は対象になり得る。同意を根拠にする場合は利用規約と分ける。[連邦法152-ФЗ 第1条1.1項・第9条](https://mintrud.gov.ru/docs/laws/130)
- 該当する場合、収集時の国外データベース利用制限と越境移転前の当局への通知を、例外も含めて確認する。GitHub Pages のアクセス記録と開発者が扱う投稿は分けて評価する。[同法12条3項・18条5項](https://mintrud.gov.ru/docs/laws/130)

### メキシコ（es）

- 継続的な提供が消費者取引に当たる場合、国内で締結する定型約款は読みやすいスペイン語で示す。包括免責、利用者への責任転嫁、外国裁判所への拘束を避ける。[連邦消費者保護法2・34・85・90条](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPC.pdf)
- 国外の管理者でも現地の処理手段を使う場合などは、単なる通信の通過にとどまるかを含め、適用範囲を確認する。[個人データ保護法施行規則4条](https://www.diputados.gob.mx/LeyesBiblio/regley/Reg_LFPDPPP.pdf)
- 適用時は管理者名・住所、処理項目と目的、利用制限、開示・訂正・削除・異議申立ての方法、変更の通知方法を明示する。国内外の第三者への移転には同意の要否を確認する。[民間保有個人データ保護法14～16・35・36条](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf)

### コロンビア（es）

- 非営利でも継続して供給する場合、消費者保護の対象になり得る。必須情報と定型約款をスペイン語で事前に示し、法定責任を制限しない。[法律1480号5・23・37・43条](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=44306)
- 国内での処理や国際法上コロンビア法が適用される場合などは、原則として本人の事前承認が必要。国外への移転先の保護水準と例外を確認する。[法律1581号2・9・10・26条](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981)
- 承認を求める際は管理者名、住所または電子連絡先、電話番号などの提示が必要。一般質問用の公開 GitHub Issues だけではこれらを満たせない。[同法12条](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981)
