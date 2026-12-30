import { BrowserRouter, Route, Routes } from "react-router-dom";
import { css, Global } from "@emotion/react";
import ReactDOM from "react-dom/client";

import { App } from "./App";
import { BarrelBoxBucketTestPage } from "./threejs/BarrelBoxBucketTestPage";
import { CourtYardTestPage } from "./threejs/CourtYardTestPage";
import { GroundMaterialTestPage } from "./threejs/GroundMaterialTestPage";
import { HayBaleTestPage } from "./threejs/HayBaleTestPage";
import { MarketStallTestPage } from "./threejs/MarketStallTestPage";
import { ThreeJsApp } from "./threejs/ThreeJsApp";
import { TowerTestPage } from "./threejs/TowerTestPage";
import { TreeTestPage } from "./threejs/TreeTestPage";
import { WallTestPage } from "./threejs/WallTestPage";
import { WellTestPage } from "./threejs/WellTestPage";

ReactDOM.createRoot(document.getElementById("root") as Element).render(
  <>
    <Global
      styles={css`
        :root {
          font-family: Inter, Avenir, Helvetica, Arial, sans-serif;
          font-size: 14px;
          line-height: 16px;
          font-weight: 400;
        }

        body {
          margin: 0;
        }
      `}
    />
    <BrowserRouter>
      <Routes>
        <Route path="/threejs" element={<ThreeJsApp />} />
        <Route path="/tree" element={<TreeTestPage />} />
        <Route path="/barrel-box-bucket" element={<BarrelBoxBucketTestPage />} />
        <Route path="/courtyard" element={<CourtYardTestPage />} />
        <Route path="/ground" element={<GroundMaterialTestPage />} />
        <Route path="/haybale" element={<HayBaleTestPage />} />
        <Route path="/marketstall" element={<MarketStallTestPage />} />
        <Route path="/tower" element={<TowerTestPage />} />
        <Route path="/wall" element={<WallTestPage />} />
        <Route path="/well" element={<WellTestPage />} />
        <Route path="/" element={<App />} />
        <Route path="*" element={<App />} />
      </Routes>
    </BrowserRouter>
  </>
);
