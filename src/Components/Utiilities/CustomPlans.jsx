import React from "react";
import { TooltipHost } from "@fluentui/react/lib/Tooltip";
import CryptoJS from "crypto-js";
import "./CustomPlans.css";
import { MyContext } from "../../App";
import { RequestLicense } from "./RequestLicense";
import { RequestLicenseEnterprise } from "./RequestLicenseEnterprise";
import { DefaultButton } from "@fluentui/react/lib/Button";
import { Dialog, DialogContent } from "@mui/material";

const tooltipStyles = {
  root: {
    display: "inline-block",
  },
};

const calloutProps = {
  gapSpace: 0,
};

const CustomPlans = ({ AppName }) => {
  const [openStandardpopup, setOpenStandardpopup] = React.useState(false);

  // Synchronous initial state check from localStorage
  const [isFromIndia, setIsFromIndia] = React.useState(() => {
    try {
      const cached = localStorage.getItem("ipInfo");
      if (cached) {
        const parsed = JSON.parse(cached);
        return parsed?.country === "IN";
      }
    } catch (e) {}
    return false;
  });

  const SiteName = React.useContext(MyContext);

  const tokenCount = [
    "25241198af9c52",
    "843b85132fe7ea",
    "6a981cfd695563",
    "1840068c4be068",
  ];

  async function getIpInfo() {
    for (const token of tokenCount) {
      try {
        const response = await fetch(`https://ipinfo.io/json?token=${token}`);
        if (!response.ok) continue;

        const data = await response.json();
        if (data && !data.error && data.status !== 429) {
          const fromIndia = data.country === "IN";
          localStorage.setItem("ipInfo", JSON.stringify(data));
          setIsFromIndia(fromIndia);
          getData(fromIndia);
          return data;
        }
      } catch (error) {}
    }
    return null;
  }

  React.useEffect(() => {
    getData(isFromIndia);
    getIpInfo();

    let textvarcolor;
    let bgmainvarcolor;
    let bgsecondvarcolor;
    let darkbtnvarcolor;
    let btnBgColor;
    let topborder;

    if (SiteName === "HR365") {
      textvarcolor = "#1f39d4";
      bgmainvarcolor = "";
      bgsecondvarcolor = "#1959e3";
      darkbtnvarcolor = "#2323ce";
      topborder = "1vw";
      btnBgColor = "linear-gradient(135deg, #1285f5 24%, #2323ce 80%)";
    } else {
      textvarcolor = "#dd1077";
      bgmainvarcolor = "#f31c88";
      bgsecondvarcolor = "#c10161";
      darkbtnvarcolor = "#f8faff";
      topborder = "2.3vw";
      btnBgColor = "linear-gradient(135deg, #1285f5 24%, #2323ce 80%)";
    }

    document.documentElement.style.setProperty("--text-color", textvarcolor);
    document.documentElement.style.setProperty("--bg-main-color", bgmainvarcolor);
    document.documentElement.style.setProperty("--bg-second-color", bgsecondvarcolor);
    document.documentElement.style.setProperty("--dark-button-color", darkbtnvarcolor);
    document.documentElement.style.setProperty("--button-bg-color", btnBgColor);
    document.documentElement.style.setProperty("--top-for-line", topborder);
  }, []);

  function formatDynamicFeatureText(feature, plan, fromIndia) {
    if (!feature) return "";

    const addOn = plan?.AddOns?.[0];
    const hasINRPrice = Boolean(
      (plan?.priceINR && plan.priceINR !== 0 && plan.priceINR !== "0") ||
        (plan?.actualPriceINR && plan.actualPriceINR !== 0 && plan.actualPriceINR !== "0") ||
        (plan?.mrpINR && plan.mrpINR !== 0 && plan.mrpINR !== "0")
    );
    const showINR = fromIndia && hasINRPrice;

    const monthlyINR =
      Number(addOn?.monthlyINR) ||
      (addOn?.priceINR ? Math.round(Number(addOn.priceINR) / 12) : null);

    const monthlyUSD =
      Number(addOn?.monthlyUSD) ||
      Number(addOn?.monthlyPrice) ||
      (addOn?.price ? Number((Number(addOn.price) / 12).toFixed(2)) : null);

    let formattedPrice = "";
    if (showINR && monthlyINR) {
      formattedPrice = `₹${monthlyINR.toLocaleString("en-IN")}`;
    } else if (!showINR && monthlyUSD) {
      formattedPrice = `$${Number.isInteger(monthlyUSD) ? monthlyUSD : monthlyUSD.toFixed(2)}`;
    }

    let updated = feature;

    // 1. Replace [PRICE-ADDON] directly with the exact add-on rate (never divide by a guessed user count)
    if (/\[PRICE-ADDON\]/i.test(updated) && formattedPrice) {
      updated = updated.replace(/\[PRICE-ADDON\]/gi, formattedPrice);
      return updated;
    }

    if (!showINR || !monthlyINR) return updated;

    // Only scale proportionally if noOfUsers is explicitly specified in the add-on JSON
    const explicitUsersCount = addOn?.noOfUsers ? parseInt(addOn.noOfUsers, 10) : null;

    // 2. Handle legacy hardcoded "$X/user" descriptions
    const perUserMonthly = explicitUsersCount
      ? Math.round(monthlyINR / explicitUsersCount)
      : monthlyINR;
    updated = updated.replace(
      /(?:Additional users at|Add-on)\s+\$\d+(?:\.\d+)?\/user/gi,
      `Additional users at ₹${perUserMonthly.toLocaleString("en-IN")}/user`
    );

    // 3. Handle legacy hardcoded "$X for every Y users" descriptions
    updated = updated.replace(
      /Add-on\s+\$\d+(?:\.\d+)?\s+for\s+every\s+(\d+)\s+users/gi,
      (match, p1) => {
        const count = parseInt(p1, 10);
        const cost =
          explicitUsersCount && count !== explicitUsersCount
            ? Math.round((monthlyINR / explicitUsersCount) * count)
            : monthlyINR;
        return `Add-on ₹${cost.toLocaleString("en-IN")} for every ${count} users`;
      }
    );

    return updated;
  }

  async function getData(activeIsFromIndia = isFromIndia) {
    const showPriceFor = "Standard";
    try {
      let plans = null;

      // Priority 1: CubicLogics REST API
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        const cacheBuster = Date.now();

        const response = await fetch(
          `https://www.cubiclogics.com/wp-json/external-api/v1/products?t=${cacheBuster}`,
          { signal: controller.signal }
        );
        clearTimeout(timeout);

        if (response.ok) {
          const item = await response.json();
          const list = item?.data?.value || item?.value || (Array.isArray(item) ? item : []);
          plans = list.find(
            (c) =>
              c.ProductName?.trim()?.toLowerCase() === AppName?.trim()?.toLowerCase() ||
              c.ProductName?.trim()?.toLowerCase().includes(AppName?.trim()?.toLowerCase())
          );
        }
      } catch (primaryError) {}

      // Priority 2: Apps365 REST API
      if (!plans) {
        try {
          const controller2 = new AbortController();
          const timeout2 = setTimeout(() => controller2.abort(), 15000);
          const cacheBuster2 = Date.now();

          const response2 = await fetch(
            `https://www.apps365.com/wp-json/external-api/v1/products?t=${cacheBuster2}`,
            { signal: controller2.signal }
          );
          clearTimeout(timeout2);

          if (response2.ok) {
            const item2 = await response2.json();
            const list2 = item2?.data?.value || item2?.value || (Array.isArray(item2) ? item2 : []);
            plans = list2.find(
              (c) =>
                c.ProductName?.trim()?.toLowerCase() === AppName?.trim()?.toLowerCase() ||
                c.ProductName?.trim()?.toLowerCase().includes(AppName?.trim()?.toLowerCase())
            );
          }
        } catch (secondaryError) {}
      }

      // Priority 3: Power Automate Fallback
      if (!plans) {
        try {
          const fallbackUrl =
            "https://defaultdb23acafbe244d519d6e5a51626269.7c.environment.api.powerplatform.com:443/powerautomate/automations/direct/workflows/b562b2e400d448a0ada797c66e8c223c/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=bBdjf8dkuY4Nu44uv3l-HEYjt26o8TQUCRpJ8uuL2FU";
          const fallbackResponse = await fetch(fallbackUrl, { method: "GET" });
          if (fallbackResponse.ok) {
            const fallbackItem = await fallbackResponse.json();
            const list3 = fallbackItem?.d?.results || fallbackItem?.data?.value || [];
            plans = list3.find(
              (c) =>
                c.ProductName?.trim()?.toLowerCase() === AppName?.trim()?.toLowerCase() ||
                c.ProductName?.trim()?.toLowerCase().includes(AppName?.trim()?.toLowerCase())
            );
          }
        } catch (fallbackError) {}
      }

      if (!plans) return;

      let UserBased = "No";
      let LiteUserBased = "No";
      let PromoPlan = "No";

      if (plans?.Data) {
        try {
          const parsed = JSON.parse(plans.Data);
          UserBased = parsed?.UserBased || "No";
          LiteUserBased = parsed?.LiteUser || "No";
          PromoPlan = parsed?.PromoPlan || "No";
        } catch (e) {}
      }

      let parsedData = parseAndCombinePlans(plans);
      const appNameLower = (plans.ProductName || AppName || "").trim().toLowerCase();

      // Only remove Standard for non-Helpdesk products
      if (!appNameLower.includes("helpdesk")) {
        parsedData = parsedData.filter((plan) => plan.title !== "Standard");
      }

      // Filter out empty placeholder tiers
      const validData = parsedData.filter(
        (item) =>
          (item.price !== undefined &&
            item.subPrice !== undefined &&
            item.TotalPrice !== undefined &&
            Array.isArray(item.plans) &&
            item.plans.length > 0 &&
            item.plans.some((plan) => plan && plan.trim() !== "")) ||
          item.isContactus === "Yes"
      );

      const container = document.getElementById("pricing-widget-container");
      if (!container) return;
      container.innerHTML = "";

      container.innerHTML = `
        <div class="pricing-widget-container">
          ${validData
            ?.map((plan, index) => {
              const isContactus = plan.isContactus === "Yes";
              const isFree = plan.price == 0;
              const isPromoPrice = plan.isPromoPrice === "Yes";
              const isPromoActive = PromoPlan === "Yes" && isPromoPrice;

              // 1. Resolve USD Pricing
              const activeUSDPrice = isPromoActive
                ? (plan.promoPrice ?? plan.price)
                : (plan.MRPprice ?? plan.actualPrice ?? plan.price);

              const activeUSDSubPrice = isPromoActive
                ? (plan.promoSubPrice ?? plan.subPrice ?? "")
                : (plan.MRPsubPrice ?? plan.actualSubPrice ?? plan.subPrice ?? "");

              // 2. Resolve INR Pricing
              const activeINRPrice = isPromoActive
                ? (plan.promoPriceINR ?? plan.priceINR ?? plan.actualPriceINR ?? plan.price)
                : (plan.MRPpriceINR ?? plan.mrpINR ?? plan.actualPriceINR ?? plan.priceINR ?? plan.price);

              const activeINRSubPrice = isPromoActive
                ? (plan.promoSubPriceINR ?? plan.subPriceINR ?? "")
                : (plan.MRPsubPriceINR ?? plan.mrpSubPriceINR ?? plan.actualSubPriceINR ?? plan.subPriceINR ?? "");

              const showINR =
                activeIsFromIndia &&
                activeINRPrice !== undefined &&
                activeINRPrice !== null &&
                activeINRPrice !== "" &&
                activeINRPrice !== 0 &&
                activeINRPrice !== "0";

              const cleanINRPrice =
                activeINRPrice !== undefined && activeINRPrice !== null
                  ? String(activeINRPrice).replace(/,/g, "").trim()
                  : "0";
              const displayINRPrice = Number(cleanINRPrice).toLocaleString("en-IN");

              // 3. Strikethrough MRP Anchor when Promo is active
              const inrMRPToDisplay =
                plan.MRPpriceINR ?? plan.mrpINR ?? plan.actualPriceINR ?? cleanINRPrice;
              const cleanMRP =
                inrMRPToDisplay !== undefined && inrMRPToDisplay !== null
                  ? String(inrMRPToDisplay).replace(/,/g, "").trim()
                  : "0";
              const inrMRPSubToDisplay =
                plan.MRPsubPriceINR ?? plan.actualSubPriceINR ?? plan.subPriceINR ?? "";

              const activeSpecialOfferText = showINR
                ? (plan.specialOfferTextINR || plan.SpecialOfferTextINR || plan.SpecialOfferText || "")
                : (plan.SpecialOfferText || "");

              return `
              <div class="plan-card ${validData?.some((x) => x.isPromoPrice === "Yes") && PromoPlan === "Yes" ? " bigPadding MRPCardStyles" : " smallPadding"}
                ${plan.MRPprice && PromoPlan === "Yes" ? " paddingStylesOfCard" : ""}
                ${index === validData.length - 1 && plan.MRPprice && PromoPlan === "Yes" && isPromoActive ? " EnterPriseCard" : index === validData.length - 1 ? "featured" : ""}
                ${!plan.MRPprice && plan.title && PromoPlan === "Yes" && isPromoActive && plan.title === "Enterprise" ? " EnterpriseCardColor" : ""}">
                
                ${activeSpecialOfferText && PromoPlan === "Yes" && isPromoActive ? `<div class="save-badge"><span class="Promo-Offtext">${activeSpecialOfferText}</span><i class="LimitedOffer"> Limited time offer*</i></div>` : ""}
                
                <h4 class="plan-title">${plan.title}</h4>
                
                <div class="${isPromoActive && (plan.MRPprice || cleanMRP !== "0") ? "FlexStyles" : "plan-price"}">
                  ${isContactus
                    ? `<div class="customPricetext">${plan.ContactusDescription || "Contact Us"}</div>`
                    : isFree
                    ? `<div>Free</div>`
                    : isPromoActive && (plan.MRPprice || cleanMRP !== "0")
                    ? showINR
                      ? `
                          <div class="ActualPriceandPlanPrice">
                            <div class="ActualPrice">
                              &#8377;${Number(cleanMRP).toLocaleString("en-IN")}
                              <div class="SubPriceUI">${inrMRPSubToDisplay}</div>
                              <span class="Borderline"></span>
                            </div>
                            <div class="PremiumPriceStyles">
                              &#8377;${displayINRPrice}
                              <div class="SubPriceUI">${activeINRSubPrice}</div>
                            </div>
                          </div>
                        `
                      : `
                          <div class="ActualPriceandPlanPrice">
                            <div class="ActualPrice">
                              $${plan.MRPprice ?? plan.actualPrice ?? plan.price}
                              <div class="SubPriceUI">${plan.MRPsubPrice ?? ""}</div>
                              <span class="Borderline"></span>
                            </div>
                            <div class="PremiumPriceStyles">
                              $${activeUSDPrice}
                              <div class="SubPriceUI">${activeUSDSubPrice ?? ""}</div>
                            </div>
                          </div>
                        `
                    : showINR
                    ? `
                      <div class="rupee-price-wrapper">
                        <span class="rupee-price-icon">&#8377;</span>
                        <span class="rupee-price">${displayINRPrice}</span>
                      </div>
                      <div class="SubPriceUI">${activeINRSubPrice}</div>
                    `
                    : `
                      <div>$${activeUSDPrice}</div>
                      <div class="SubPriceUI">${activeUSDSubPrice ?? ""}</div>
                    `
                  }
                </div>

                ${!isContactus
                  ? `<p class="billing-info" style="visibility:${isFree || isContactus ? "hidden" : "visible"};border-bottom:${LiteUserBased === "Yes" ? "0.15vw solid #ddd" : "0px solid #ddd"};">
                      ${UserBased === "Yes" ? "per user / month, billed yearly" : "per month, billed yearly"}
                    </p>`
                  : ""
                }

                ${LiteUserBased === "Yes" && !isContactus
                  ? `<div>
                      <div class="plan-price">
                        ${plan.LiteUserprice == 0
                          ? `<div>Free</div>`
                          : !activeIsFromIndia
                          ? `<div>$${plan.LiteUserprice}</div>
                             <div class="SubPriceUI">${plan.LiteUsersubPrice ?? ""}</div>`
                          : plan.LiteUserpriceINR
                          ? `<div class="rupee-price-wrapper">
                               <span class="rupee-price-icon">&#8377;</span>
                               <span class="rupee-price">${Number(String(plan.LiteUserpriceINR).replace(/,/g, "")).toLocaleString("en-IN")}</span>
                             </div>
                             <div class="SubPriceUI">${plan.LiteUsersubPriceINR ?? ""}</div>`
                          : `<div>$${plan.LiteUserprice}</div>
                             <div class="SubPriceUI">${plan.LiteUsersubPrice ?? ""}</div>`
                        }
                      </div>
                      <p class="billing-info" style="visibility:${plan.LiteUserprice == 0 ? "hidden" : "visible"};">
                        per lite user / month, billed yearly
                      </p>
                    </div>`
                  : ""
                }

                ${plan.SpecialDescription && (plan.MRPprice || cleanMRP !== "0") && PromoPlan === "Yes" && isPromoActive
                  ? `<p class="special-description">${plan.SpecialDescription}</p>`
                  : ""
                }

                <h3 class="plan-features-title">
                  ${index > 0 ? "Everything in " + validData[index - 1].title + " and..." : (validData?.[index]?.title || "") + " Plan Features"}
                </h3>

                <ul class="plan-features">
                  ${plan.plans
                    .map((feature) => {
                      const displayFeature = formatDynamicFeatureText(feature, plan, activeIsFromIndia);
                      return displayFeature
                        ? `<li><span class="tick-icon"><div class="checkIconandFeature"><span class="checkmarkicon">&#10003;</span></div></span><span class="helpdesktoolTipStyles">${displayFeature}</span></li>`
                        : "";
                    })
                    .join("")}
                </ul>

                <div class="custom-elementor-shortcode">
                  <button class="buy-price ${index === validData.length - 1 && (!plan.MRPprice || PromoPlan !== "Yes" || !isPromoActive) ? "CustomAddToCartEnterprise" : "CustomAddToCart"}"
                    id="${isContactus ? "RequestLicenseEnterprise" : (isFree || showPriceFor.includes(plan.title)) ? "openCustomPricePopup" : `std${index + 1}`}"
                    data-ids="${3154 + index}">
                    <a href="#!" id="std${index + 1}1">
                      ${isContactus
                        ? (plan.title === "Enterprise" && (appNameLower.includes("clm") || appNameLower.includes("contract")) ? "Let’s Connect" : "Request License")
                        : (isFree || showPriceFor.includes(plan.title))
                        ? "Request License"
                        : "Add To Cart"}
                    </a>
                  </button>
                </div>
              </div>`;
            })
            .join("")}
        </div>
      `;

      const requestBtn = document.getElementById("openCustomPricePopup");
      if (requestBtn) {
        requestBtn.addEventListener("click", () => handleOpenpopup());
      }
      const enterpriseBtn = document.getElementById("RequestLicenseEnterprise");
      if (enterpriseBtn) {
        enterpriseBtn.addEventListener("click", () => handleOpenEnterPrisepopup());
      }

      validData.forEach((plan, index) => {
        const addToCartButton = document.getElementById(`std${index + 1}`);
        if (addToCartButton) {
          addToCartButton.addEventListener("click", () =>
            getTxID(plan, LiteUserBased, activeIsFromIndia, PromoPlan, plans.ProductName, UserBased)
          );
        }
      });
    } catch (e) {
      console.error("Error loading pricing data:", e);
    }
  }

  function parseAndCombinePlans(data) {
    return [
      { title: "Standard", ...JSON.parse(data.P1Plans || "{}") },
      { title: "Plus", ...JSON.parse(data.P2Plans || "{}") },
      { title: "Premium", ...JSON.parse(data.P3Plans || "{}") },
      { title: "Enterprise", ...JSON.parse(data.P4Plans || "{}") },
    ];
  }

  function decryptFromBase64Url(encryptedText) {
    let secretKey = "Super@Salt";
    let base64 = encryptedText.replace(/-/g, "+").replace(/_/g, "/");
    let decrypted = CryptoJS.AES.decrypt(atob(base64), secretKey);
    return decrypted.toString(CryptoJS.enc.Utf8);
  }

  function encryptToBase64Url(text) {
    let secretKey = "Super@Salt";
    let encrypted = CryptoJS.AES.encrypt(text, secretKey).toString();
    let base64 = btoa(encrypted);
    return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function createProductItem(img, name, description, price, GUID, isINRItem = false, select = {}) {
    return {
      price: {
        description: description || "",
        billing_cycle: {
          frequency: 1,
          interval: "year",
        },
        tax_mode: "external",
        unit_price: {
          amount: (Number(price) * 100).toString(),
          currency_code: isINRItem ? "INR" : "USD",
        },
        custom_data: {
          selectedYear: "1 year",
          productGuid: GUID || name || "",
          appName: select.appName || "",
          planTitle: select.planTitle || "",
          itemType: select.itemType || "plan",
          addOnName: select.addOnName || "",
          region: isINRItem ? "IN" : "INTL",
        },
        product: {
          name: name || "",
          image_url: img || "",
          tax_category: "saas",
        },
      },
      quantity: 1,
    };
  }

  function isStringValidated(value) {
    return typeof value === "string" && value !== null && value !== undefined && value !== "";
  }

  function filterUniqueProducts(cartItems) {
    const uniqueProducts = [];
    const seenDescriptions = new Set();

    cartItems?.forEach((item) => {
      const description = item.price.description;
      if (!seenDescriptions.has(description)) {
        uniqueProducts.push(item);
        seenDescriptions.add(description);
      }
    });

    return uniqueProducts;
  }

  function handleOpenpopup() {
    const popup = document.getElementById("customPricePopup");
    if (popup) popup.style.display = "flex";
  }

  function handleOpenEnterPrisepopup() {
    const popup = document.getElementById("customEnterPrisePopup");
    if (popup) popup.style.display = "flex";
  }

  function handleClosepopup() {
    const popup = document.getElementById("customPricePopup");
    if (popup) popup.style.display = "none";
    const enterprisePopup = document.getElementById("customEnterPrisePopup");
    if (enterprisePopup) enterprisePopup.style.display = "none";
  }

  async function getTxID(
    plan,
    LiteUserBased,
    activeIsFromIndia = isFromIndia,
    globalPromoPlan = "No",
    appName = "",
    UserBased = "No"
  ) {
    const sel = (itemType, extra = {}) => ({
      appName,
      planTitle: plan?.title || "",
      itemType,
      ...extra,
    });

    const hasINRPrice = Boolean(
      (plan?.priceINR && plan.priceINR !== 0 && plan.priceINR !== "0") ||
        (plan?.actualPriceINR && plan.actualPriceINR !== 0 && plan.actualPriceINR !== "0") ||
        (plan?.mrpINR && plan.mrpINR !== 0 && plan.mrpINR !== "0")
    );
    const useINR = activeIsFromIndia && hasINRPrice;

    const isPromoActive =
      (globalPromoPlan === "Yes" || plan?.PromoPlan === "Yes") && plan?.isPromoPrice === "Yes";

    const userMultiplier = UserBased === "Yes" ? Number(plan?.NoOfUsers) || 1 : 1;

    const inrSub = plan?.actualSubPriceINR ?? plan?.MRPsubPriceINR ?? plan?.subPriceINR ?? "00";
    const baseMonthlyINR = Number(plan?.actualPriceINR ?? plan?.MRPpriceINR ?? plan?.mrpINR ?? 0);
    const fullMonthlyINR = baseMonthlyINR > 0 ? baseMonthlyINR + Number(inrSub) / 100 : 0;

    const calculatedMRPAnnualINR =
      fullMonthlyINR > 0 ? Math.round(fullMonthlyINR * 12 * userMultiplier * 100) / 100 : null;

    const usdSub = plan?.actualSubPrice ?? plan?.MRPsubPrice ?? plan?.subPrice ?? "00";
    const baseMonthlyUSD = Number(plan?.actualPrice ?? plan?.MRPprice ?? plan?.price ?? 0);
    const fullMonthlyUSD = baseMonthlyUSD > 0 ? baseMonthlyUSD + Number(usdSub) / 100 : 0;

    const calculatedMRPAnnualUSD =
      fullMonthlyUSD > 0 ? Math.round(fullMonthlyUSD * 12 * userMultiplier * 100) / 100 : null;

    const activeUSDTotal = isPromoActive
      ? (plan?.promoTotalPrice ?? plan?.TotalPrice)
      : (plan?.MRPTotalPrice ?? calculatedMRPAnnualUSD ?? plan?.TotalPrice);

    const activeINRTotal = isPromoActive
      ? (plan?.promoTotalPriceINR ?? plan?.TotalPriceINR ?? plan?.priceINR)
      : (plan?.MRPTotalPriceINR ?? calculatedMRPAnnualINR ?? plan?.TotalPriceINR ?? plan?.priceINR);

    const mainPrice = useINR ? activeINRTotal : activeUSDTotal;

    let staticbody = {
      items:
        isStringValidated(plan?.AddOns?.[0]?.name) &&
        plan?.AddOns?.[0]?.price &&
        plan?.AddOns?.[0]?.price != 0
          ? LiteUserBased == "Yes"
            ? [
                createProductItem(
                  plan?.ProductImage,
                  plan?.ProductTitle,
                  plan?.ProductDescription,
                  mainPrice,
                  plan?.ProductGUID,
                  useINR,
                  sel("plan")
                ),
                createProductItem(
                  plan?.ProductImage,
                  plan?.ProductTitleLiteUser,
                  plan?.ProductDescriptionLiteUser,
                  useINR && plan?.LiteUserTotalPriceINR
                    ? plan.LiteUserTotalPriceINR
                    : plan?.LiteUserTotalPrice,
                  plan?.ProductGUID,
                  useINR,
                  sel("lite")
                ),
                ...plan?.AddOns?.map((addOn) =>
                  createProductItem(
                    plan?.ProductImage,
                    addOn?.name,
                    addOn?.description,
                    useINR && addOn?.priceINR ? addOn.priceINR : addOn?.price,
                    addOn?.guid,
                    useINR,
                    sel("addon", { addOnName: addOn?.name || "" })
                  )
                ),
              ]
            : [
                createProductItem(
                  plan?.ProductImage,
                  plan?.ProductTitle,
                  plan?.ProductDescription,
                  mainPrice,
                  plan?.ProductGUID,
                  useINR,
                  sel("plan")
                ),
                ...plan?.AddOns?.map((addOn) =>
                  createProductItem(
                    plan?.ProductImage,
                    addOn?.name,
                    addOn?.description,
                    useINR && addOn?.priceINR ? addOn.priceINR : addOn?.price,
                    addOn?.guid,
                    useINR,
                    sel("addon", { addOnName: addOn?.name || "" })
                  )
                ),
              ]
          : LiteUserBased == "Yes"
          ? [
              createProductItem(
                plan?.ProductImage,
                plan?.ProductTitle,
                plan?.ProductDescription,
                mainPrice,
                plan?.ProductGUID,
                useINR,
                sel("plan")
              ),
              createProductItem(
                plan?.ProductImage,
                plan?.ProductTitleLiteUser,
                plan?.ProductDescriptionLiteUser,
                useINR && plan?.LiteUserTotalPriceINR
                  ? plan.LiteUserTotalPriceINR
                  : plan?.LiteUserTotalPrice,
                plan?.ProductGUID,
                useINR,
                sel("lite")
              ),
            ]
          : [
              createProductItem(
                plan?.ProductImage,
                plan?.ProductTitle,
                plan?.ProductDescription,
                mainPrice,
                plan?.ProductGUID,
                useINR,
                sel("plan")
              ),
            ],
    };

    let Existingcart = localStorage.getItem("storedUpdatedAppURL")
      ? JSON.parse(decryptFromBase64Url(localStorage.getItem("storedUpdatedAppURL")))
      : [];

    let currency_code = useINR ? "INR" : Existingcart?.currency_code || "USD";
    let currency_symbol = useINR ? "₹" : Existingcart?.currency_symbol || "$";
    let userInfo = Existingcart ? Existingcart?.userInfo || {} : {};

    let NewCurrentItems = staticbody?.items;
    let finalCartItems =
      Existingcart?.currency_code === currency_code && Array.isArray(Existingcart?.items)
        ? Existingcart.items.concat(NewCurrentItems)
        : NewCurrentItems;

    const uniqueCartItems = filterUniqueProducts(finalCartItems);
    let URL = JSON.stringify({
      items: uniqueCartItems,
      currency_code: currency_code,
      currency_symbol: currency_symbol,
      currency: currency_code,
      userInfo: userInfo,
    });

    let nextpageURL = encryptToBase64Url(URL);
    localStorage.setItem("storedUpdatedAppURL", nextpageURL);
    localStorage.setItem("storedActualAppURL", nextpageURL);

    let siteurl = "";
    if (SiteName === "HR365") {
      siteurl = "https://www.hr365.us/checkout/";
    } else {
      siteurl = "https://www.apps365.com/checkout/";
    }

    const urlToStore = `${siteurl}?producturl=${nextpageURL}`;
    window.open(urlToStore, "_self");
  }

  return (
    <>
      <div id="pricing-widget-container" data-plan-type={AppName || "Asset 365"}>
        <div className="loader-wrapper">
          <div className="loader">
            <span></span>
            <span></span>
            <span></span>
            <span></span>
            <span></span>
            <span></span>
            <span></span>
            <span></span>
            <span></span>
            <span></span>
            <span></span>
            <span></span>
          </div>
          <div className="loading-text">Loading Plans...</div>
        </div>
      </div>

      <div id="customPricePopup" style={{ display: "none" }} className="popup-overlay">
        <RequestLicense handleClosepopup={handleClosepopup} />
      </div>

      <div id="customEnterPrisePopup" style={{ display: "none" }} className="popup-overlay">
        <RequestLicenseEnterprise handleClosepopup={handleClosepopup} />
      </div>
    </>
  );
};

export default CustomPlans;