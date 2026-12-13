import { Router } from "wouter";
import { RouteTable } from "@/components/route-table";
import { SiteDataProvider } from "@/lib/site-data";

function App() {
  return (
    <SiteDataProvider>
      <Router base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <RouteTable />
      </Router>
    </SiteDataProvider>
  );
}

export default App;
