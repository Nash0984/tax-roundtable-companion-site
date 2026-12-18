import { Router as WouterRouter } from "wouter";
import { RouteTable } from "@/components/route-table";
import { AssistantProvider } from "@/lib/assistant-context";
import { AuthProvider } from "@/lib/auth";
import { SiteDataProvider } from "@/lib/site-data";

export const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function App() {
  return (
    <WouterRouter base={basePath}>
      <SiteDataProvider>
        <AuthProvider>
          <AssistantProvider>
            <RouteTable />
          </AssistantProvider>
        </AuthProvider>
      </SiteDataProvider>
    </WouterRouter>
  );
}

export default App;
