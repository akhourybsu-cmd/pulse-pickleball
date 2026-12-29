import { Link } from "react-router-dom";
import { SIGNUP_URL } from "@/components/homepage/marketingContent";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkles } from "lucide-react";

interface DemoSignUpCTAProps {
  variant?: "card" | "inline";
}

export const DemoSignUpCTA = ({ variant = "card" }: DemoSignUpCTAProps) => {
  if (variant === "inline") {
    return (
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 py-6">
        <p className="text-muted-foreground text-sm">Ready to track your own stats?</p>
        <Button 
          asChild
          className="shadow-md"
        >
          <Link to={SIGNUP_URL}>
            <Sparkles className="w-4 h-4 mr-2" />
            Create Your Account
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <Card className="border-primary/30 bg-gradient-to-br from-primary/5 to-primary/10">
      <CardHeader className="text-center pb-2">
        <CardTitle className="text-xl sm:text-2xl">Ready for your next match?</CardTitle>
        <CardDescription className="text-base">
          Keep your scores, find playing partners and follow your progress.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex justify-center pb-6">
        <Button 
          size="lg" 
          asChild
          className="h-auto max-w-full whitespace-normal px-4 py-3 shadow-lg hover:shadow-xl transition-shadow"
        >
          <Link to={SIGNUP_URL}>
            <Sparkles className="w-5 h-5 mr-2" />
            Create Your Account
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
};
