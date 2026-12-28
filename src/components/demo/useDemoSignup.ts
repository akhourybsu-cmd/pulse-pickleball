import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { SIGNUP_URL } from "@/components/homepage/marketingContent";

export function useDemoSignup() {
  const navigate = useNavigate();
  return () => toast.info("Create a free account to use this feature.", {
    action: { label: "Sign up", onClick: () => navigate(SIGNUP_URL) },
  });
}
