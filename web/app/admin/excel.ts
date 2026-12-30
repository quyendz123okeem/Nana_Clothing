import { api } from "../lib";
const keys = [
  "id",
  "name",
  "description",
  "price",
  "sale",
  "material",
  "categoryId",
  "brandId",
  "deleted",
];
export async function exportProducts() {
  const { Workbook } = await import("exceljs");
  const book = new Workbook(),
    sheet = book.addWorksheet("Sản phẩm");
  sheet.columns = keys.map((key) => ({
    key,
    header: key,
    width: key === "description" ? 65 : 30,
  }));
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  for (let page = 1; ; page++) {
    const products = await api("admin/data/product?page=" + page);
    sheet.addRows(products);
    if (products.length < 25) break;
  }
  sheet.autoFilter = "A1:I1";
  const a = document.createElement("a");
  a.download = "NA-NA.xlsx";
  a.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  a.click();
  URL.revokeObjectURL(a.href);
}
export async function importProducts(file: File) {
  if (file.size > 5000000) throw Error("Tệp tối đa 5 MB");
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheet = book.worksheets[0];
  if (
    !sheet ||
    sheet.rowCount > 501 ||
    keys.some((k, i) => sheet.getCell(1, i + 1).text !== k)
  )
    throw Error("Dùng file mẫu xuất từ cửa hàng, tối đa 500 dòng.");
  const data: any[] = [];
  sheet.eachRow((row, n) => {
    if (n === 1) return;
    const item: any = {};
    keys.forEach((key, i) => {
      const cell = row.getCell(i + 1);
      if (cell.formula) throw Error("Không nhập công thức ở dòng " + n);
      item[key] = cell.text.trim();
    });
    data.push(item);
  });
  return data;
}
