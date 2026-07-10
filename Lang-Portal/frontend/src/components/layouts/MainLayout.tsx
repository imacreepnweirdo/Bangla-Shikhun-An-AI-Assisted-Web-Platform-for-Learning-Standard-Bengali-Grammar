interface MainLayoutProps {
  children: React.ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
  return (
    <main className="flex-1 min-h-screen overflow-auto bg-blue-50">
      <div className="p-6 md:p-8">
        {children}
      </div>
    </main>
  );
}
