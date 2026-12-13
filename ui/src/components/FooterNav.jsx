import React, { useContext } from "react";
import "./footerNav.css";
import { NavLink } from 'react-router-dom';
import { AuthContext } from '../utils/AuthContext.jsx';

const FooterNav = () => {
  const currentYear = new Date().getFullYear();
  const { user } = useContext(AuthContext);
  
  return (
    <footer className="footer">
      {/* Top Section — Main Content */}
      <div className="footerTop">
        <div className="footerSection footerBrand">
          <div className="footerLogo">
            <span className="footerLogoText">CBT<span className="footerAccent">-V2</span></span>
          </div>
          <p className="footerDescription">
            A modern Computer-Based Testing platform designed for secure, 
            efficient, and fair examinations. Built with cutting-edge technology 
            to deliver seamless testing experiences.
          </p>
        </div>

        <div className="footerSection footerLinks">
          <h4>Quick Links</h4>
          <ul>
            <li><NavLink to="/">Home</NavLink></li>
            <li><NavLink to="/register">Register</NavLink></li>
            {user && (
              <li><NavLink to="/select-exam">My Exams</NavLink></li>
            )}
            {user?.role === 'ADMIN' && (
              <li><NavLink to="/admin">Admin Panel</NavLink></li>
            )}
          </ul>
        </div>

        <div className="footerSection footerLinks">
          <h4>Resources</h4>
          <ul>
            <li><a href="#">Help Center</a></li>
            <li><a href="#">Exam Guidelines</a></li>
            <li><a href="#">Technical Support</a></li>
            <li><NavLink to="/feedback">Feedback</NavLink></li>
          </ul>
        </div>

        <div className="footerSection footerContact">
          <h4>Contact Us</h4>
          <div className="contactItem">
            <span className="contactIcon">📧</span>
            <span>support@cbt-platform.com</span>
          </div>
          <div className="contactItem">
            <span className="contactIcon">📞</span>
            <span>+234 XXX XXX XXXX</span>
          </div>
          <div className="contactItem">
            <span className="contactIcon">📍</span>
            <span>School Campus</span>
          </div>
        </div>
      </div>

      {/* Divider */}
      <div className="footerDivider"></div>

      {/* Bottom Section — Copyright */}
      <div className="footerBottom">
        <p className="copyright">
          © {currentYear} CBT-V2. All rights reserved.
        </p>
        <p className="poweredBy">
          Powered by <strong>GIKPS</strong> • Built with ❤️ for Education
        </p>
      </div>
    </footer>
  );
};

export default FooterNav;
