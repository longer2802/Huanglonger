import { useEffect } from "react";
import App from "./app.jsx";
import { installIcons } from "./icons.js";
import "./hr.css";

export default function Entry() {
  useEffect(() => { installIcons(); }, []);
  return <App />;
}
