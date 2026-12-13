import React, { useEffect, useState, useContext } from "react";
import "./headerNav.css";
import { NavLink, useNavigate } from "react-router-dom";
import logo from "../assets/img/logo.png";
import defaultAvatar from "../assets/img/newPic.png";
import { AuthContext } from "../utils/AuthContext.jsx";

const HeaderNav = () => {
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { token, user, handleLogout } = useContext(AuthContext);

  // Detect scroll for sticky header effect
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const logOut = () => {
    handleLogout();
    navigate("/");
  };

  const redirectToHome = () => {
    navigate("/");
  };

  const toggleMenu = () => {
    setIsMenuOpen(!isMenuOpen);
  };

  // Avatar URL — use uploaded passport photo if available, otherwise default
  const avatarUrl = user?.passportPhoto
    ? (user.passportPhoto.startsWith('http') ? user.passportPhoto : `/api/passports/${user.passportPhoto}`)
    : defaultAvatar;

  return (
    <header className={`headers ${scrolled ? 'scrolled' : ''}`}>
      {/* Logo Section */}
      <div className="headerLogo" onClick={redirectToHome}>
        <img className="logoImg" src={logo} alt="CBT Logo" />
        <span className="logoText">CBT<span className="logoAccent">-V2</span></span>
      </div>

      {/* Desktop Navigation */}
      <nav className={`desktopNav ${isMenuOpen ? 'mobile-open' : ''}`}>
        <ul className="navListParent">
          <li className="listItems">
            <NavLink to="/" className={({ isActive }) => `navLink ${isActive ? 'active' : ''}`} onClick={toggleMenu}>
               Home
            </NavLink>
          </li>
          {token && (
            <>
              <li className="listItems">
                <NavLink to="/select-exam" className={({ isActive }) => `navLink ${isActive ? 'active' : ''}`} onClick={toggleMenu}>
                   My Exams
                </NavLink>
              </li>
              {(user?.role === 'ADMIN' || user?.role === 'LECTURER') && (
                <li className="listItems">
                  <NavLink to="/admin" className={({ isActive }) => `navLink ${isActive ? 'active' : ''}`} onClick={toggleMenu}>
                     {user?.role === 'LECTURER' ? 'Question Manager' : 'Admin Panel'}
                  </NavLink>
                </li>
              )}
            </>
          )}
          {!token && (
            <>
              <li className="listItems">
                <NavLink to="/register" className={({ isActive }) => `navLink ${isActive ? 'active' : ''}`} onClick={toggleMenu}>
                    Register
                </NavLink>
              </li>
            </>
          )}
        </ul>
      </nav>

      {/* Right Section — User Info + Auth Buttons */}
      <div className="headerRight">
        {token && user ? (
          <>
            <div className="userGreeting" onClick={toggleMenu}>
              <img 
                className="headerAvatar" 
                src={avatarUrl} 
                alt="User avatar"
                loading="lazy"
                onError={(e) => { e.target.src = defaultAvatar; }}
              />
              <span className="userName">{user.name}</span>
            </div>
            <button className="logoutBtn" onClick={logOut}>
              Logout
            </button>
          </>
        ) : (
          <NavLink to="/" className="loginButton" onClick={toggleMenu}>
            Login
          </NavLink>
        )}

        {/* Mobile Hamburger */}
        <button className={`hamburger ${isMenuOpen ? 'open' : ''}`} onClick={toggleMenu}>
          <span className="bar"></span>
          <span className="bar"></span>
          <span className="bar"></span>
        </button>
      </div>
    </header>
  );
};

export default HeaderNav;
