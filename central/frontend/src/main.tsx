import ReactDOM from "react-dom/client";
import App from "./App";

import {
 ThemeProvider,
 createTheme
} from "@mui/material";

import "./index.css";

const theme = createTheme({
 palette: {
   mode: "dark",
   primary: {
     main: "#1e88e5"
   },
   background: {
     default: "#07111f",
     paper: "#0d1728"
   }
 }
});

ReactDOM.createRoot(
 document.getElementById("root")!
).render(
 <ThemeProvider theme={theme}>
   <App />
 </ThemeProvider>
);