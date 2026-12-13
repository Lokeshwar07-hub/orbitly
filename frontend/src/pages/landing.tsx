import { About, Creator } from "../components/landing/about";
import { FinalCta, Footer } from "../components/landing/closing";
import { Features } from "../components/landing/features";
import { Hero } from "../components/landing/hero";
import { Navbar } from "../components/landing/navbar";
import { HowItWorks, Showcase } from "../components/landing/showcase";

export function LandingPage() {
  return <div className="landing-page min-h-screen overflow-x-clip bg-background text-foreground"><Navbar /><main><Hero /><Features /><Showcase /><HowItWorks /><About /><Creator /><FinalCta /></main><Footer /></div>;
}
