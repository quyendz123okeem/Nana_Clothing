import { shopChart, weightSize } from "./shop-chart";
import { classify } from "./buyer-intent";
import { normalize, preferences, budget } from "./stylist";
type Turn = { role: string; body: string };
export const formatPrice = (n: number) => n.toLocaleString("vi-VN") + " ₫";
export function codes(text: string) {
  return [
    ...new Set(
      Array.from(
        normalize(text).matchAll(/\b(ad|mt|s|v)[ -]?(\d{3})\b/g),
        (m) => m[1].toUpperCase() + m[2],
      ),
    ),
  ];
}
export function conversation(history: Turn[], message: string) {
  const clean = (t: string) =>
    normalize(t)
      .trim()
      .replace(/\bm(\d\d)\b/g, "1m$1")
      .replace(/\bcao\s*1(\d\d)(?:\s*cm)?\b/g, "cao 1m$1")
      .replace(/\b(1m\d\d)\s+(\d\d)(?=\s*(?:$|a$|mac|size))/g, "$1 $2kg")
      .replace(/(\d)\s*ky\b/g, "$1kg")
      .replace(/(\d)\s*can\b/g, "$1kg")
      .replace(/\b1m(\d)(?!\d)/g, "1m$10")
      .replace(/\b1[.,](\d\d)\s*m?\b(?!\s*(?:tr|trieu|k|kg))/g, "1m$1")
      .replace(/(\d)(?=1m\d\d\b)/g, "$1 ")
      .replace(/(1m\d\d)(?=\d{2}kg)/g, "$1 ")
      .replace(
        /\b(?:nang|can nang)\s*(\d{2,3})(?![\d.,])\b(?!\s*(?:k|kg|cm|trieu))/g,
        "nang $1kg",
      );
  const q = clean(message),
    intent = classify(message);
  const previous = history.at(-1)?.body || "";
  const code = codes(message)[0];
  const prior =
    history
      .slice()
      .reverse()
      .map((t) => codes(t.body))
      .find((x) => x.length) ?? [];
  const ordinal = q.match(
    /\b(?:mau|cai|chiec|so|bo)(?: thu| so)? (dau tien|dau|mot|hai|ba|1|2|3|cuoi)\b/,
  )?.[1];
  const chosen = ordinal
    ? prior[
        ordinal === "cuoi"
          ? prior.length - 1
          : /^(hai|2)$/.test(ordinal)
            ? 1
            : /^(ba|3)$/.test(ordinal)
              ? 2
              : 0
      ]
    : undefined;
  const current = preferences([], message);
  const newSearch = !!(
    current.kind ||
    current.category ||
    current.occasion ||
    budget(message) ||
    /\b(tim|goi y|xem them|mau khac|re hon|thap hon|doi mau|doi sang)\b/.test(q)
  );
  const unsure =
    intent === "unsure" ||
    /\b(phan van|khong chac|chua (ro|biet|do)|khong (ro|biet|nho)|ko biet|khong co thuoc)\b/.test(
      q,
    );
  const measuring =
    intent === "measure" || /cach do|do (the nao|kieu gi|lam sao)/.test(q);
  const sizing =
    /\b(?:v[123]|vong [123]|mong|hong)\s*[:=]?\s*\d{2,3}\b/.test(q) ||
    intent === "size" ||
    measuring ||
    /\b(so do|chieu cao|nguc|vong eo|eo\s*\d+|can nang|chon (size|sz)|tu van (size|sz|co)|size gi|size nao|co nao|vua khong|bang size|mac vua)\b|\d\s*(kg|cm)|\b1m\d{1,2}\b|\b1[.,]\d\d\s*m\b/.test(
      q,
    ) ||
    (/\b(size|sz)\b/.test(q) &&
      !current.size &&
      !/con|co nhung|may size/.test(q));
  const waiting =
    /chiều cao|cân nặng|cao bao nhiêu|nặng bao nhiêu|chị cao|chị nặng|vòng ngực|vòng eo|thường mặc|số đo|bảng cỡ|thước dây/i.test(
      previous,
    );
  const casualSize = q
    .match(
      /(?:^|\b(?:mac|lay|thuong|hay mac|size|sz|co)\s+)(s|m|l|xl|2xl|xxl)(?:\s+(?:a|nhe|thoi|thuong|la vua))?[.!? ]*$/i,
    )?.[1]
    ?.toUpperCase()
    .replace("XXL", "2XL");
  const asksStock = /\b(?:con|co)(?: nhung| san| may)? (?:size|sz|co)\b/.test(
    q,
  );
  const triple = q.match(
    /^(?:so do (?:3 vong )?|3 vong )?(\d{2,3})\s*[-/, ]\s*(\d{2,3})\s*[-/, ]\s*(\d{2,3})(?:\s*cm)?[.! ]*$/,
  );
  function replyValue(q: string, previous: string) {
    const bare = q.match(/^(\d{2,3})(?:\s*a)?$/)?.[1];
    if (!bare) return "";
    if (/Vòng eo của chị|xin thêm vòng eo/.test(previous)) return "eo " + bare;
    if (/xin thêm vòng ngực/.test(previous)) return "nguc " + bare;
    return bare &&
      /cao bao nhiêu|chị cao|chiều cao/i.test(previous) &&
      Number(bare) >= 140
      ? bare + "cm"
      : bare && /nặng bao nhiêu|cân nặng/i.test(previous) && Number(bare) < 120
        ? bare + "kg"
        : "";
  }
  const answer = replyValue(q, previous);
  const sizingNow =
    !!triple ||
    !!answer ||
    (sizing && !asksStock) ||
    (waiting && (unsure || !!casualSize || /^\d{2,3}[\s/,;-]+\d{2,3}/.test(q)));
  const changing = !!code || (newSearch && !sizingNow);
  const focus = code || chosen || (!changing ? prior[0] : undefined);
  const earlier: string[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const t = history[i];
    if (t.role !== "user") continue;
    const prevCode = codes(t.body)[0];
    if (
      (prevCode && focus && prevCode !== focus) ||
      /nguoi khac|tim moi|cho me|cho em gai/.test(normalize(t.body))
    )
      break;
    earlier.push(
      replyValue(clean(t.body), history[i - 1]?.body || "") || clean(t.body),
    );
    if (prevCode) break;
  }
  const all = [
    answer,
    q,
    ...((code && code !== prior[0]) || /cho me|nguoi khac|cho em gai/.test(q)
      ? []
      : earlier),
  ]
    .join(" ; ")
    .replace(/\b(?:ad|mt|s|v)[ -]?\d{3}(?:[-_][a-z0-9]+)*\b/g, " ");
  const pair =
    triple ||
    (waiting ? q.match(/^(\d{2,3})[\s/,;-]+(\d{2,3})(?:\s*cm)?[.! ]*$/) : null);
  const chest =
    pair?.[1] ||
    all.match(
      /\b(?:nguc|vong 1\b|v1\b)\s*(?:la|:|=)?\s*(\d{2,3})(?:\s*cm)?\b(?!\s*(?:kg|k|nghin|trieu|cai|chiec|bo)\b)/,
    )?.[1];
  const waist =
    pair?.[2] ||
    all.match(
      /\b(?:eo|vong 2\b|v2\b)\s*(?:la|:|=)?\s*(\d{2,3})(?:\s*cm)?\b(?!\s*(?:kg|k|nghin|trieu|cai|chiec|bo)\b)/,
    )?.[1];
  const kg = all
    .match(/\b(\d{2,3}(?:[.,]\d+)?)\s*kg\b/)?.[1]
    ?.replace(",", ".");
  const height = all
    .replace(/(?:nguc|eo|vong 1|vong 2|v1|v2)\s*[:=]?\s*\d{2,3}\s*cm/g, " ")
    .match(/\b1m(\d\d)\b|\b1[.,](\d\d)\s*m\b|\b1(\d\d)\s*cm\b/);
  const h = height?.slice(1).find(Boolean);
  const hip =
    triple?.[3] ||
    all.match(/\b(?:mong|hong|vong 3|v3)\s*[:=]?\s*(\d{2,3})\b/)?.[1];
  const byWeight = kg
    ? weightSize(Number(kg), h ? 100 + Number(h) : undefined)
    : undefined;
  const build = [h && "cao 1m" + h, kg && "nặng " + kg + " kg"]
    .filter(Boolean)
    .join(", ");
  return {
    q,
    quantity: Number(
      q.match(/\b(\d{1,2})\s*(?:cai|chiec|bo|san pham)\b/)?.[1] || 0,
    ),
    intent,
    asksStock,
    code,
    prior,
    ordinal,
    chosen,
    focus,
    current,
    newSearch,
    unsure,
    measuring,
    sizingNow,
    casualSize,
    waiting,
    chest,
    waist,
    build,
    kg,
    h,
    hip,
    byWeight,
  };
}
export function sizingReply(
  c: ReturnType<typeof conversation>,
  fit: string | null,
) {
  const subject = c.focus ? " mẫu " + c.focus : "";
  if (c.measuring)
    return "Chị đặt thước ngang phần đầy nhất của ngực, rồi đo chỗ eo nhỏ nhất, khoảng 4 cm trên rốn. Chị để thước vừa sát người, đừng siết nhé.";
  if (fit) {
    const size = fit.match(/phù hợp size (\S+)/)?.[1];
    if (!size)
      return "Vòng ngực và vòng eo của chị đang ở hai khoảng size khác nhau. Chị đo lại giúp em phần eo trên rốn khoảng 4 cm nhé.";
    const row = shopChart.find((r) => r.name === size);
    if (row && c.hip && (+c.hip < row.hip[0] || +c.hip > row.hip[1]))
      return (
        "Ngực và eo của chị vừa size " +
        size +
        " nhưng vòng mông nằm ngoài khoảng " +
        row.hip.join("–") +
        " cm. Chị thường mặc cỡ nào để em xem thêm phần hông nhé?"
      );
    return (
      "Dạ với vòng ngực " +
      c.chest +
      " cm và eo " +
      c.waist +
      " cm, em gợi ý size " +
      size +
      (subject ? " cho" + subject : "") +
      " chị nhé."
    );
  }
  if (c.unsure)
    return (
      "Không sao chị ạ." +
      (subject ? " Với" + subject + ", chị" : " Chị") +
      " thường mặc size nào ạ? Nếu đang phân vân, chị gửi em vòng ngực và vòng eo để em xem kỹ hơn nhé."
    );
  if (c.chest)
    return (
      "Dạ ngực chị " + c.chest + " cm. Vòng eo của chị bao nhiêu cm nữa ạ?"
    );
  if (c.waist)
    return "Eo chị " + c.waist + " cm rồi, chị cho em xin thêm vòng ngực nhé.";
  if (c.byWeight)
    return (
      "Dạ chị " +
      c.build +
      " thì em gợi ý size " +
      c.byWeight +
      (subject ? " cho" + subject : "") +
      " nhé. Chị thường mặc size nào ạ?"
    );
  if (c.kg && !c.h)
    return (
      "Dạ chị nặng " +
      c.kg +
      " kg, chị cao bao nhiêu để em xem size" +
      (subject ? " cho" + subject : "") +
      " ạ?"
    );
  if (c.kg && c.h)
    return (
      "Dạ chị " +
      c.build +
      " thì bảng bên em chưa có cỡ khớp hẳn. Chị thường mặc size nào, hoặc chị gửi em vòng ngực và vòng eo để em xem kỹ hơn nhé."
    );
  if (c.h) return "Chị cao 1m" + c.h + " rồi, chị nặng bao nhiêu kg ạ?";
  return (
    "Dạ" +
    (subject ? ", với" + subject + ", chị" : " chị") +
    " cho em xin chiều cao và cân nặng nhé. Nếu tiện, chị cũng có thể gửi vòng ngực, vòng eo và vòng mông theo cm ạ."
  );
}
