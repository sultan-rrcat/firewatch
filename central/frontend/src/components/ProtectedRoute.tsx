import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute() {
  const { token } = useAuth();

  // If there's no token, kick them to the login screen
  if (!token) {
    return <Navigate to="/login" replace />;
  }

  // Otherwise, render the child routes (Dashboard, Logs, etc.)
  return <Outlet />;
}