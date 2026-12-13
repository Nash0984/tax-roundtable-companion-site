import { Router } from "wouter";
import { RouteTable } from "@/components/route-table";

function App() {
  return <Router base={import.meta.env.BASE_URL.replace(/\/$/, "")}><RouteTable/></Router>;
}

export default App;
