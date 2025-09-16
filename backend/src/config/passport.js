const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const JwtStrategy = require('passport-jwt').Strategy;
const ExtractJwt = require('passport-jwt').ExtractJwt;
const { User } = require('../models');
const logger = require('../utils/logger');

// Google OAuth Strategy
passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: process.env.GOOGLE_CALLBACK_URL || '/api/auth/google/callback'
}, async (accessToken, refreshToken, profile, done) => {
  try {
    const { id, emails, displayName, photos } = profile;
    const email = emails[0].value;
    const picture = photos[0]?.value;

    logger.info(`Google OAuth attempt for: ${email}`);

    // Find or create user
    let user = await User.findOne({ where: { google_id: id } });
    
    if (!user) {
      user = await User.findOne({ where: { email } });
      if (user) {
        // Update existing user with Google ID
        await user.update({ google_id: id, picture });
      } else {
        // Create new user
        user = await User.create({
          google_id: id,
          email,
          name: displayName,
          picture,
          role: 'marketing_manager'
        });
        logger.info(`New user created via Google OAuth: ${email}`);
      }
    }

    return done(null, user);
  } catch (error) {
    logger.error('Google OAuth strategy error:', error);
    return done(error, null);
  }
}));

// JWT Strategy
passport.use(new JwtStrategy({
  jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
  secretOrKey: process.env.JWT_SECRET
}, async (payload, done) => {
  try {
    const user = await User.findByPk(payload.id);
    
    if (user) {
      return done(null, user);
    } else {
      return done(null, false);
    }
  } catch (error) {
    logger.error('JWT strategy error:', error);
    return done(error, false);
  }
}));

module.exports = passport;

