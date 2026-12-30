import Validation from "./validation";
import "./style.css";
export const metadata = {
  metadataBase: new URL(process.env.PUBLIC_URL || "http://localhost:3000"),
  title: "NA&NA Clothing | Thời trang Việt",
  description: "Khám phá bộ sưu tập NA&NA, mua sắm và tư vấn phối đồ.",
  openGraph: { images: ["/banner.png"] },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <Validation />
        {children}
      </body>
    </html>
  );
}
