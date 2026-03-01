import Link from "next/link";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Activity, Shield, Bot, Zap, ArrowRight, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export default function LandingPage() {
  return (
    <div className="flex flex-col min-h-screen">
      {/* Navigation */}
      <header className="px-6 py-4 flex items-center justify-between border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
            <Shield className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-xl font-bold tracking-tight">MongoGuard</span>
        </div>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <Link href="#features" className="text-muted-foreground hover:text-foreground transition-colors">Features</Link>
          <Link href="#how-it-works" className="text-muted-foreground hover:text-foreground transition-colors">How it Works</Link>
          <Link href="#pricing" className="text-muted-foreground hover:text-foreground transition-colors">Pricing</Link>
        </nav>
        <div className="flex items-center gap-4">
          <ThemeToggle />
          <Link href="/login" className="text-sm font-medium text-muted-foreground hover:text-foreground hidden md:block">
            Sign In
          </Link>
          <Link href="/dashboard" className={buttonVariants()}>
            Get Started <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="py-24 md:py-32 px-6 flex flex-col items-center text-center max-w-5xl mx-auto space-y-8">
          <div className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80">
            <span className="flex h-2 w-2 rounded-full bg-primary mr-2 animate-pulse"></span>
            Introducing MongoGuard 2.0
          </div>
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight bg-gradient-to-r from-foreground to-muted-foreground bg-clip-text text-transparent">
            AI-Powered Database <br className="hidden md:block"/> Observability
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl">
            Detect anomalies, analyze slow queries, and talk directly to your database logs with our specialized Gemini AI model. Resolve issues before they affect your users.
          </p>
          <div className="flex sm:flex-row flex-col gap-4 pt-4">
            <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "h-12 px-8 text-base")}>
              Go to Dashboard
            </Link>
            <Button size="lg" variant="secondary" className="h-12 px-8 text-base">
              View Documentation
            </Button>
          </div>
        </section>

        {/* Features Grid */}
        <section id="features" className="py-24 px-6 bg-muted/50 border-y">
          <div className="max-w-6xl mx-auto space-y-16">
            <div className="text-center space-y-4">
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight">Everything you need to monitor MongoDB</h2>
              <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
                Stop guessing what's wrong with your database. Get real-time insights and AI-driven root cause analysis.
              </p>
            </div>
            
            <div className="grid md:grid-cols-3 gap-8">
              <Card className="bg-background/50 border-0 shadow-none">
                <CardContent className="pt-6 space-y-4">
                  <div className="h-12 w-12 rounded-lg bg-blue-500/10 flex items-center justify-center">
                    <Activity className="h-6 w-6 text-blue-500" />
                  </div>
                  <h3 className="text-xl font-semibold">Real-time Metrics</h3>
                  <p className="text-muted-foreground leading-relaxed">
                    Monitor precise throughput, latency, and resource utilization as it happens with our high-frequency agent.
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-background/50 border-0 shadow-none">
                <CardContent className="pt-6 space-y-4">
                  <div className="h-12 w-12 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                    <Shield className="h-6 w-6 text-emerald-500" />
                  </div>
                  <h3 className="text-xl font-semibold">Anomaly Detection</h3>
                  <p className="text-muted-foreground leading-relaxed">
                    Our statistical models automatically baseline your traffic patterns and alert you when things deviate significantly.
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-background/50 border-0 shadow-none">
                <CardContent className="pt-6 space-y-4">
                  <div className="h-12 w-12 rounded-lg bg-purple-500/10 flex items-center justify-center">
                    <Bot className="h-6 w-6 text-purple-500" />
                  </div>
                  <h3 className="text-xl font-semibold">Gemini AI Analyst</h3>
                  <p className="text-muted-foreground leading-relaxed">
                    Just chat with your database. Ask "why are queries slow right now?" and let Gemini analyze the metrics and logs for you.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Social Proof / Call to action */}
        <section className="py-32 px-6 flex flex-col items-center text-center max-w-4xl mx-auto space-y-8">
          <Zap className="h-16 w-16 text-yellow-500 mb-4" />
          <h2 className="text-4xl font-bold tracking-tight">Ready to superpower your database monitoring?</h2>
          <p className="text-xl text-muted-foreground">
            Join thousands of developers using MongoGuard to keep their applications fast and reliable.
          </p>
          <div className="pt-8">
            <Link
              href="/dashboard"
              className={cn(buttonVariants({ size: "lg" }), "h-14 rounded-full px-10 text-lg")}
            >
              Get Started for Free
            </Link>
            <p className="text-sm text-muted-foreground mt-4">No credit card required. 14-day free trial.</p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="py-12 px-6 border-t flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-muted-foreground" />
          <span className="text-sm font-semibold text-muted-foreground">MongoGuard Inc.</span>
        </div>
        <p className="text-sm text-muted-foreground">
          © {new Date().getFullYear()} MongoGuard. All rights reserved.
        </p>
        <div className="flex items-center gap-4">
          <Link href="#" className="text-sm text-muted-foreground hover:text-foreground">Terms</Link>
          <Link href="#" className="text-sm text-muted-foreground hover:text-foreground">Privacy</Link>
          <Link href="#" className="text-sm text-muted-foreground hover:text-foreground">Contact</Link>
        </div>
      </footer>
    </div>
  );
}
