export const metadata = {
  title: "LOGISTARS管理",
  description: "LOGISTARS 運用管理コンソール",
  applicationName: "LOGISTARS管理",
  manifest: "/manifest-admin.json",
  appleWebApp: {
    capable: true,
    title: "LOGISTARS管理",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: "/admin-logo.jpg",
    apple: "/admin-logo.jpg",
  },
};

export default function AdminLayout({ children }) {
  return <>{children}</>;
}