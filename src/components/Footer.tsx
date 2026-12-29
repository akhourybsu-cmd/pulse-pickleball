import { Link } from "react-router-dom";
import { APP_VERSION, LAST_UPDATED } from "@/config/version";

export const Footer = () => {
  return (
    <footer className="border-t bg-muted/30 py-4 mt-auto">
      <div className="container mx-auto px-4 text-center">
        <p className="text-xs text-muted-foreground">
          PULSE{" "}
          <Link 
            to="/changelog" 
            className="text-foreground underline-offset-2 underline transition-colors"
          >
            v{APP_VERSION}
          </Link>
          {" "}· Updated {LAST_UPDATED}
        </p>
      </div>
    </footer>
  );
};
