import "./globals.css";

export const metadata = {
  title: "Smart Parking — Gate Monitor",
  description: "Hệ thống giám sát & nhận diện biển số xe máy cổng bãi giữ xe",
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
