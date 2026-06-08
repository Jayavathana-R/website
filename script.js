const menuToggle = document.querySelector(".menu-toggle");
const siteNav = document.querySelector(".site-nav");
const enquiryForm = document.querySelector(".enquiry-form");
const formNote = document.querySelector(".form-note");
const applicationForm = document.querySelector(".application-form");
const applicationNote = document.querySelector(".application-note");
const applicationModal = document.querySelector(".application-modal");
const openApplicationButtons = document.querySelectorAll("[data-open-application]");
const closeApplicationButtons = document.querySelectorAll("[data-close-application]");
const courseModal = document.querySelector(".course-modal");
const openCourseButtons = document.querySelectorAll("[data-open-courses]");
const closeCourseButtons = document.querySelectorAll("[data-close-courses]");
const courseDetails = document.querySelectorAll("[data-course-detail]");
const courseDetailList = document.querySelector(".course-detail-list");
const nextStepModal = document.querySelector(".next-step-modal");
const nextStepMessage = document.querySelector(".next-step-message");
const closeNextStepButtons = document.querySelectorAll("[data-close-next-step]");
const validationEnquiryButton = document.querySelector("[data-go-enquiry]");
const apiBaseUrl = window.location.protocol === "file:" ? "http://localhost:3000" : "";

function getFormData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function submitForm(url, data) {
  const response = await fetch(`${apiBaseUrl}${url}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(data)
  });

  const responseText = await response.text();
  let result = {};

  try {
    result = responseText ? JSON.parse(responseText) : {};
  } catch (error) {
    throw new Error("Server returned an invalid response. Please restart the Python backend and try again.");
  }

  if (!response.ok) {
    throw new Error(result.message || "Something went wrong. Please try again.");
  }

  return result;
}

if (menuToggle && siteNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = siteNav.classList.toggle("is-open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  });

  siteNav.addEventListener("click", (event) => {
    const isTrigger = event.target.closest(".nav-link-trigger");
    if (event.target.matches("a") || (event.target.matches("button") && !isTrigger)) {
      siteNav.classList.remove("is-open");
      menuToggle.setAttribute("aria-expanded", "false");
    }
  });
}

// Dropdown Navigation Logic
const dropdowns = document.querySelectorAll(".nav-dropdown");

dropdowns.forEach((dropdown) => {
  const trigger = dropdown.querySelector(".nav-link-trigger");
  if (trigger) {
    // Open on hover (mouseenter) for desktop viewports
    dropdown.addEventListener("mouseenter", () => {
      if (window.innerWidth > 980) {
        dropdowns.forEach((d) => {
          if (d !== dropdown) {
            d.classList.remove("is-open");
            d.querySelector(".nav-link-trigger")?.setAttribute("aria-expanded", "false");
          }
        });
        dropdown.classList.add("is-open");
        trigger.setAttribute("aria-expanded", "true");
      }
    });

    // Close on mouseleave for desktop viewports
    dropdown.addEventListener("mouseleave", () => {
      if (window.innerWidth > 980) {
        dropdown.classList.remove("is-open");
        trigger.setAttribute("aria-expanded", "false");
      }
    });

    // Click/Touch support for all viewports
    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const isOpen = dropdown.classList.contains("is-open");

      // Close all other dropdowns
      dropdowns.forEach((d) => {
        d.classList.remove("is-open");
        d.querySelector(".nav-link-trigger")?.setAttribute("aria-expanded", "false");
      });

      // Toggle current dropdown
      if (!isOpen) {
        dropdown.classList.add("is-open");
        trigger.setAttribute("aria-expanded", "true");
      } else {
        dropdown.classList.remove("is-open");
        trigger.setAttribute("aria-expanded", "false");
      }
    });
  }
});

// Close dropdowns when clicking outside
document.addEventListener("click", () => {
  dropdowns.forEach((dropdown) => {
    dropdown.classList.remove("is-open");
    dropdown.querySelector(".nav-link-trigger")?.setAttribute("aria-expanded", "false");
  });
});

if (enquiryForm && formNote) {
  enquiryForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = enquiryForm.querySelector('button[type="submit"]');
    const formData = getFormData(enquiryForm);

    formNote.textContent = "Sending your enquiry...";
    submitButton.disabled = true;

    try {
      const result = await submitForm("/api/enquiry", formData);
      formNote.textContent = result.message;
      enquiryForm.reset();
    } catch (error) {
      formNote.textContent = `${error.message} Open the .env file and add the Gmail App Password in SMTP_PASS.`;
    } finally {
      submitButton.disabled = false;
    }
  });
}

openApplicationButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (courseModal && courseModal.open) {
      const activeCourseDetail = document.querySelector(".course-detail.is-active");
      if (activeCourseDetail && applicationForm) {
        const courseTitle = activeCourseDetail.querySelector("h3")?.textContent;
        const courseSelect = applicationForm.querySelector('select[name="course"]');
        if (courseSelect && courseTitle) {
          Array.from(courseSelect.options).forEach((option) => {
            if (option.textContent === courseTitle) {
              option.selected = true;
            }
          });
        }
      }
      courseModal.close();
    }

    if (applicationModal) {
      applicationModal.showModal();
    }
  });
});

closeApplicationButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (applicationModal) {
      applicationModal.close();
    }
  });
});

if (applicationModal) {
  applicationModal.addEventListener("click", (event) => {
    if (event.target === applicationModal) {
      applicationModal.close();
    }
  });
}

function openCourseModal(selectedCourse) {
  if (courseDetailList) {
    courseDetailList.classList.toggle("is-single", Boolean(selectedCourse));
  }

  courseDetails.forEach((detail) => {
    const isSelected = detail.dataset.courseDetail === selectedCourse;

    detail.classList.toggle("is-active", isSelected);
    detail.hidden = Boolean(selectedCourse) && !isSelected;
  });

  if (courseModal) {
    const applyButton = courseModal.querySelector('a[href^="admissions.html"]');
    if (applyButton) {
      if (selectedCourse) {
        applyButton.setAttribute("href", `admissions.html?apply=true&course=${selectedCourse}`);
      } else {
        applyButton.setAttribute("href", "admissions.html?apply=true");
      }
    }
    courseModal.showModal();
  }
}

openCourseButtons.forEach((button) => {
  button.addEventListener("click", () => {
    openCourseModal(button.dataset.course);
  });

  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openCourseModal(button.dataset.course);
    }
  });
});

closeCourseButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (courseModal) {
      courseModal.close();
    }
  });
});

if (courseModal) {
  courseModal.addEventListener("click", (event) => {
    if (event.target === courseModal) {
      courseModal.close();
    }
  });
}

function openNextStepModal(formData, message) {
  if (nextStepMessage) {
    nextStepMessage.textContent = `${message} Faculty validation is required before payment for ${formData.student_name} - ${formData.course}.`;
  }

  if (applicationModal && applicationModal.open) {
    applicationModal.close();
  }

  if (nextStepModal) {
    nextStepModal.showModal();
  }
}

closeNextStepButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (nextStepModal) {
      nextStepModal.close();
    }
  });
});

if (nextStepModal) {
  nextStepModal.addEventListener("click", (event) => {
    if (event.target === nextStepModal) {
      nextStepModal.close();
    }
  });
}

if (validationEnquiryButton) {
  validationEnquiryButton.addEventListener("click", () => {
    if (nextStepModal) {
      nextStepModal.close();
    }

    window.location.href = "contact.html";
  });
}

let dobPicker, joiningDatePicker;

if (typeof flatpickr !== "undefined" && document.querySelector('input[name="date_of_birth"]')) {
  dobPicker = flatpickr('input[name="date_of_birth"]', {
    changeMonth: true,
    changeYear: true,
    minDate: "1940-01-01",
    maxDate: "today",
    dateFormat: "Y-m-d",
    altInput: true,
    altFormat: "d-m-Y",
    allowInput: true,
    static: true
  });
}

if (typeof flatpickr !== "undefined" && document.querySelector('input[name="joining_date"]')) {
  joiningDatePicker = flatpickr('input[name="joining_date"]', {
    changeMonth: true,
    changeYear: true,
    minDate: "today",
    dateFormat: "Y-m-d",
    altInput: true,
    altFormat: "d-m-Y",
    allowInput: true,
    static: true
  });
}

if (applicationForm && applicationNote) {
  applicationForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = applicationForm.querySelector('button[type="submit"]');
    const formData = getFormData(applicationForm);

    applicationNote.textContent = "Sending application and confirmation email...";
    submitButton.disabled = true;

    try {
      const result = await submitForm("/api/apply", formData);
      applicationNote.textContent = result.message;
      applicationForm.reset();
      if (dobPicker) dobPicker.clear();
      if (joiningDatePicker) joiningDatePicker.clear();
      openNextStepModal(formData, result.message);
    } catch (error) {
      applicationNote.textContent = error.message;

      if (error.message.startsWith("Application received")) {
        applicationForm.reset();
        if (dobPicker) dobPicker.clear();
        if (joiningDatePicker) joiningDatePicker.clear();
        openNextStepModal(formData, error.message);
      }
    } finally {
      submitButton.disabled = false;
      applicationNote.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
}

// Auto-open application modal and select course if query param is set (e.g. ?apply=true&course=python)
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.has("apply") && applicationModal) {
  const courseParam = urlParams.get("course");
  if (courseParam && applicationForm) {
    const courseSelect = applicationForm.querySelector('select[name="course"]');
    if (courseSelect) {
      const courseMap = {
        python: "Python Programming",
        web: "Web Development",
        java: "Java Programming",
        data: "Data Analytics",
        ai: "AI & Machine Learning",
        cloud: "Cloud & DevOps Basics"
      };

      const targetCourseName = courseMap[courseParam.toLowerCase()] || courseParam;

      // Find the option matching the target course
      const matchingOption = Array.from(courseSelect.options).find((option) => {
        return option.textContent.toLowerCase() === targetCourseName.toLowerCase() ||
               option.value.toLowerCase() === targetCourseName.toLowerCase();
      });

      if (matchingOption) {
        // Clear all options and only keep the matching one
        courseSelect.innerHTML = "";
        const newOption = document.createElement("option");
        newOption.textContent = matchingOption.textContent;
        newOption.value = matchingOption.value || matchingOption.textContent;
        newOption.selected = true;
        courseSelect.appendChild(newOption);
      }
    }
  }

  setTimeout(() => {
    applicationModal.showModal();
  }, 100);
}



